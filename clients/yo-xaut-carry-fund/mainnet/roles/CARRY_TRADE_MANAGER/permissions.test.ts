import {
  id,
  keccak256,
  MaxUint256,
  parseUnits,
  toUtf8Bytes,
  ZeroAddress,
  ZeroHash,
} from "ethers"
import { Clearance, processPermissions } from "zodiac-roles-sdk"
import { applyPermissions } from "@/test/helpers"
import { preprocessPermissions } from "../../../../../helpers/apply"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import { compoundV3, morpho, USDC, USDG, USDT, XAUt, yo } from "@/addresses/eth"
import { aaveV4GoldReserve as reserve } from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import { parameters as mainParameters } from "../../instances/main_prod"
import managerCalls from "../MANAGER/permissions/calls"
import managerActions from "../MANAGER/permissions/_actions"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"
const vaultRelayer = "0xC92E8bdf79f0507f65a392b0ab4667716BFE0110" // GPv2VaultRelayer

const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const goldSpokeAddress = contracts.mainnet.aaveV4.goldSpoke
const spoke = () => kit.asMember.aaveV4.goldSpoke
const erc20 = () => kit.asMember.weth
const pool = () => kit.asMember.aaveV3.poolCoreV3
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
const comet = () => kit.asMember.compoundV3.comet.attach(compoundV3.ciUSDCv3)

// The surplus sweep's CoW appData: keccak256 of the exact JSON kpk-agents' CTM surplus sweep
// builds. Hashed here rather than copied, so a typo in the pinned value in _actions.ts fails
// the allowed cases.
const appDataJson = (metadata: object) =>
  JSON.stringify({
    version: "1.11.0",
    appCode: "CarryTradeSurplusSweep",
    environment: "production",
    metadata,
  })
const sweepAppData = keccak256(
  toUtf8Bytes(appDataJson({ source: "kpk_agents_ctm_surplus_sweep" }))
)

const cowOrder = (
  sellToken: string,
  buyToken: string,
  kind = "sell",
  receiver: string = avatar.address,
  feeAmountBP = 0,
  appData: string = sweepAppData
) =>
  kit.asMember.cowSwap.orderSigner.signOrder.delegateCall(
    {
      sellToken,
      buyToken,
      sellAmount: 1000000n,
      buyAmount: 1n,
      feeAmount: 0n,
      receiver,
      validTo: Math.round(Date.now() / 1000) + 30 * 60,
      kind: id(kind),
      partiallyFillable: false,
      sellTokenBalance: id("erc20"),
      buyTokenBalance: id("erc20"),
      appData,
    },
    30 * 60,
    feeAmountBP
  )

describe("yo-xaut-carry-fund mainnet CARRY_TRADE_MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v3 Core: XAUt collateral", () => {
    it("approves XAUt to the Pool, including a reset to 0, not to a stranger", async () => {
      await expect(erc20().attach(XAUt).approve(poolCoreV3, 0n)).toBeAllowed()
      await expect(
        erc20().attach(XAUt).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(XAUt).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("supplies, enables as collateral (true only) and withdraws XAUt for the avatar", async () => {
      await expect(pool().supply(XAUt, 1n, avatar.address, 0)).toBeAllowed()
      await expect(
        pool().setUserUseReserveAsCollateral(XAUt, true)
      ).toBeAllowed()
      await expect(pool().withdraw(XAUt, 1n, avatar.address)).toBeAllowed()
      await expect(
        pool().withdraw(XAUt, MaxUint256, avatar.address)
      ).toBeAllowed()
      await expect(
        pool().setUserUseReserveAsCollateral(XAUt, false)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(pool().supply(XAUt, 1n, stranger, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().withdraw(XAUt, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("does not switch eMode", async () => {
      await expect(pool().setUserEMode(43)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Aave v4 Gold Spoke: XAUt collateral, USDC / USDT debt", () => {
    it.each([
      ["XAUt", XAUt],
      ["USDC", USDC],
      ["USDT", USDT],
    ])(
      "approves %s to the Spoke, including a reset to 0",
      async (_n, token) => {
        await expect(
          erc20().attach(token).approve(goldSpokeAddress, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(goldSpokeAddress, parseUnits("1", 6))
        ).toBeAllowed()
      }
    )

    it("does not approve USDG to the Spoke, nor XAUt / USDC / USDT to a stranger", async () => {
      await expect(
        erc20().attach(USDG).approve(goldSpokeAddress, 1n)
      ).toBeForbidden()
      for (const token of [XAUt, USDC, USDT]) {
        await expect(
          erc20().attach(token).approve(stranger, 1n)
        ).toBeForbidden()
      }
    })

    it("supplies, enables (true only) and withdraws XAUt (reserve 0) for the avatar", async () => {
      await expect(
        spoke().supply(reserve.xautCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().setUsingAsCollateral(reserve.xautCore, true, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(reserve.xautCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(reserve.xautCore, MaxUint256, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().setUsingAsCollateral(reserve.xautCore, false, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("borrows and repays USDC (1) and USDT (7) for the avatar", async () => {
      for (const id of [reserve.usdcCore, reserve.usdtCore]) {
        await expect(spoke().borrow(id, 1n, avatar.address)).toBeAllowed()
        await expect(spoke().repay(id, 1n, avatar.address)).toBeAllowed()
        await expect(
          spoke().repay(id, MaxUint256, avatar.address)
        ).toBeAllowed()
      }
    })

    it("pins onBehalfOf to the avatar on every call", async () => {
      const fail = Status.ParameterNotAllowed
      await expect(
        spoke().supply(reserve.xautCore, 1n, stranger)
      ).toBeForbidden(fail)
      await expect(
        spoke().withdraw(reserve.xautCore, 1n, stranger)
      ).toBeForbidden(fail)
      await expect(
        spoke().setUsingAsCollateral(reserve.xautCore, true, stranger)
      ).toBeForbidden(fail)
      await expect(
        spoke().borrow(reserve.usdcCore, 1n, stranger)
      ).toBeForbidden(fail)
      await expect(spoke().repay(reserve.usdtCore, 1n, stranger)).toBeForbidden(
        fail
      )
    })

    it("does not touch other reserves (USDG 3, XAUt debt, stablecoin collateral)", async () => {
      const fail = Status.ParameterNotAllowed
      await expect(spoke().borrow(3, 1n, avatar.address)).toBeForbidden(fail)
      await expect(
        spoke().borrow(reserve.xautCore, 1n, avatar.address)
      ).toBeForbidden(fail)
      await expect(spoke().repay(3, 1n, avatar.address)).toBeForbidden(fail)
      await expect(
        spoke().supply(reserve.usdcCore, 1n, avatar.address)
      ).toBeForbidden(fail)
      await expect(
        spoke().withdraw(reserve.usdcCore, 1n, avatar.address)
      ).toBeForbidden(fail)
      await expect(
        spoke().setUsingAsCollateral(reserve.usdcCore, true, avatar.address)
      ).toBeForbidden(fail)
    })

    it("does not scope the user refresh calls", async () => {
      await expect(
        spoke().updateUserDynamicConfig(avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(spoke().updateUserRiskPremium(avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("keeps the earlier approvals (Pool, vaults)", async () => {
      await expect(erc20().attach(XAUt).approve(poolCoreV3, 1n)).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(morpho.kpkUsdcYieldV2, 1n)
      ).toBeAllowed()
      await expect(erc20().attach(USDC).approve(yo.usdEdge, 1n)).toBeAllowed()
    })
  })

  describe("Aave v3 Core: USDC debt", () => {
    it("approves USDC to the Pool, including a reset to 0", async () => {
      await expect(erc20().attach(USDC).approve(poolCoreV3, 0n)).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeAllowed()
    })

    it("borrows and repays USDC for the avatar only", async () => {
      await expect(pool().borrow(USDC, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(pool().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
      await expect(pool().borrow(USDC, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().repay(USDC, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("does not borrow USDT or USDG", async () => {
      await expect(
        pool().borrow(USDT, 1n, 2, 0, avatar.address)
      ).toBeForbidden()
      await expect(
        pool().borrow(USDG, 1n, 2, 0, avatar.address)
      ).toBeForbidden()
    })

    it("does not supply or withdraw USDC on the Pool", async () => {
      await expect(pool().supply(USDC, 1n, avatar.address, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().withdraw(USDC, 1n, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })
  })

  describe("Morpho Vaults: the USDC menu", () => {
    const vaults = [
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
      morpho.kpkYoEcosystem,
    ]

    it.each(vaults)(
      "approves, deposits and withdraws on %s (avatar only)",
      async (v) => {
        await expect(erc20().attach(USDC).approve(v, 0n)).toBeAllowed()
        await expect(
          erc20().attach(USDC).approve(v, parseUnits("1", 6))
        ).toBeAllowed()
        await expect(vault(v).deposit(1n, avatar.address)).toBeAllowed()
        await expect(
          vault(v).withdraw(1n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(vault(v).deposit(1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(
          vault(v).withdraw(1n, stranger, avatar.address)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          vault(v).withdraw(1n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
      }
    )

    it.each(vaults)(
      "forbids redeem, mint and force deallocate on %s (a plain withdraw pulls through the liquidity adapter)",
      async (v) => {
        await expect(
          vault(v).redeem(1n, avatar.address, avatar.address)
        ).toBeForbidden(Status.FunctionNotAllowed)
        await expect(vault(v).mint(1n, avatar.address)).toBeForbidden(
          Status.FunctionNotAllowed
        )
        await expect(
          vault(v).forceDeallocate(stranger, "0x", 1n, avatar.address)
        ).toBeForbidden(Status.FunctionNotAllowed)
        await expect(
          vault(v).forceDeallocate(stranger, "0x", 1n, stranger)
        ).toBeForbidden(Status.FunctionNotAllowed)
      }
    )

    it("does not touch kpk USDC Prime v2 or a USDT vault", async () => {
      const prime = morpho.kpkUsdcPrimeV2
      await expect(
        erc20().attach(USDC).approve(prime, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(vault(prime).deposit(1n, avatar.address)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
      await expect(
        vault(prime).withdraw(1n, avatar.address, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        vault(morpho.kpkUsdtPrimeV2).deposit(1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("yoUSD Edge (YO Protocol): deposit and requestRedeem", () => {
    const edge = () => kit.asMember.yo.edgeVault.attach(yo.usdEdge)

    it("approves USDC to the Edge vault, including a reset to 0", async () => {
      await expect(erc20().attach(USDC).approve(yo.usdEdge, 0n)).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(yo.usdEdge, parseUnits("1", 6))
      ).toBeAllowed()
    })

    it("does not approve USDT to the Edge vault or USDC to a stranger", async () => {
      await expect(
        erc20().attach(USDT).approve(yo.usdEdge, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("deposits for the avatar only", async () => {
      await expect(edge().deposit(1n, avatar.address)).toBeAllowed()
      await expect(edge().deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("requests a redeem with receiver and owner pinned to the avatar", async () => {
      await expect(
        edge().requestRedeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        edge().requestRedeem(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        edge().requestRedeem(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("does not redeem, withdraw or mint", async () => {
      await expect(
        edge().redeem(1n, avatar.address, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        edge().withdraw(1n, avatar.address, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(edge().mint(1n, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("does not approve or transfer the Edge share token", async () => {
      await expect(
        erc20().attach(yo.usdEdge).approve(stranger, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        erc20().attach(yo.usdEdge).transfer(stranger, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("Compound v3 ciUSDCv3: not scoped", () => {
    it("does not approve USDC, supply or withdraw", async () => {
      await expect(
        erc20().attach(USDC).approve(compoundV3.ciUSDCv3, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(comet().supply(USDC, 1n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
      await expect(comet().withdraw(USDC, 1n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
    })
  })

  describe("CowSwap USDC -> XAUt (CTM surplus sweep)", () => {
    it("signs sell and buy orders with the pinned appData, fee 0 and the avatar as receiver", async () => {
      await expect(
        cowOrder(USDC, XAUt, "sell", avatar.address, 0, sweepAppData)
      ).toBeAllowed()
      await expect(
        cowOrder(USDC, XAUt, "buy", avatar.address, 0, sweepAppData)
      ).toBeAllowed()
    })

    it("approves USDC to the GPv2 vault relayer", async () => {
      await expect(
        erc20().attach(USDC).approve(vaultRelayer, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(erc20().attach(USDC).approve(vaultRelayer, 0n)).toBeAllowed()
    })

    it("forbids any other appData on USDC -> XAUt: a partner fee, ZeroHash, another hash", async () => {
      // Same document plus a 1% CoW partner fee to a third party
      const withPartnerFee = keccak256(
        toUtf8Bytes(
          appDataJson({
            partnerFee: { volumeBps: 100, recipient: stranger },
            source: "kpk_agents_ctm_surplus_sweep",
          })
        )
      )
      for (const appData of [
        withPartnerFee,
        ZeroHash,
        keccak256(toUtf8Bytes("TEST")),
      ]) {
        await expect(
          cowOrder(USDC, XAUt, "sell", avatar.address, 0, appData)
        ).toBeForbidden()
      }
    })

    it("forbids a fee, a third-party receiver and the zero address as receiver", async () => {
      await expect(
        cowOrder(USDC, XAUt, "sell", avatar.address, 1, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDC, XAUt, "sell", stranger, 0, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDC, XAUt, "sell", ZeroAddress, 0, sweepAppData)
      ).toBeForbidden()
    })

    it("forbids XAUt -> USDC (one way), USDT on either side and USDG", async () => {
      const pairs: [string, string][] = [
        [XAUt, USDC],
        [USDC, USDT],
        [USDT, XAUt],
        [XAUt, USDT],
        [USDC, USDG],
        [USDG, XAUt],
      ]
      for (const [sell, buy] of pairs) {
        await expect(
          cowOrder(sell, buy, "sell", avatar.address, 0, sweepAppData)
        ).toBeForbidden()
      }
    })

    it("does not approve USDC to a stranger, nor XAUt or USDT to the relayer", async () => {
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
      for (const token of [XAUt, USDT]) {
        await expect(
          erc20().attach(token).approve(vaultRelayer, 1n)
        ).toBeForbidden()
      }
    })
  })

  describe("MANAGER superset", () => {
    // The Sub modifier calls through MANAGER on the Exec modifier: a (target, selector) the
    // MANAGER lacks would revert in production.
    const expand = async (
      actions: any,
      calls: any,
      params: typeof parameters
    ) =>
      processPermissions(
        await preprocessPermissions(
          { allowedActions: actions, allowedCalls: calls },
          params
        )
      ).targets

    it("allows every (target, selector) of CARRY_TRADE_MANAGER", async () => {
      const carry = await expand(allowedActions, allowedCalls, parameters)
      const manager = await expand(managerActions, managerCalls, mainParameters)
      const managerKeys = new Set(
        manager.flatMap((t) =>
          t.clearance === Clearance.Target
            ? [`${t.address.toLowerCase()}:*`]
            : (t.functions ?? []).map(
                (f) => `${t.address.toLowerCase()}:${f.selector}`
              )
        )
      )
      const missing = carry.flatMap((t) =>
        (t.functions ?? [])
          .map((f) => `${t.address.toLowerCase()}:${f.selector}`)
          .filter(
            (k) =>
              !managerKeys.has(k) && !managerKeys.has(`${k.split(":")[0]}:*`)
          )
      )
      expect(carry.length).toBeGreaterThan(0)
      expect(missing).toEqual([])
    })
  })
})
