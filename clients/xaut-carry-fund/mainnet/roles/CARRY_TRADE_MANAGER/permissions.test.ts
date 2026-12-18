import { MaxUint256, id, keccak256, parseUnits, toUtf8Bytes } from "ethers"
import { Clearance, processPermissions } from "zodiac-roles-sdk"
import { applyPermissions } from "@/test/helpers"
import { preprocessPermissions } from "../../../../../helpers/apply"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import { morpho, USDC, USDG, USDT, XAUt, yo } from "@/addresses/eth"
import { aaveV4GoldReserve as reserve } from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import { parameters as mainParameters } from "../../instances/main_prod"
import managerCalls from "../MANAGER/permissions/calls"
import managerActions from "../MANAGER/permissions/_actions"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const goldSpokeAddress = contracts.mainnet.aaveV4.goldSpoke
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const spoke = () => kit.asMember.aaveV4.goldSpoke
const pool = () => kit.asMember.aaveV3.poolCoreV3
const erc20 = () => kit.asMember.weth
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
const distributor = () => kit.asMember.merkl.angleDistributor

const cowOrder = (
  sellToken: string,
  buyToken: string,
  kind = "sell",
  receiver: string = avatar.address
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
      appData: keccak256(toUtf8Bytes("TEST")),
    },
    30 * 60,
    0
  )

describe("xaut-carry-fund mainnet CARRY_TRADE_MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v4 Gold Spoke: XAUt collateral, USDC / USDT debt", () => {
    it("approves XAUt to the Spoke, including a reset to 0, not to a stranger", async () => {
      await expect(
        erc20().attach(XAUt).approve(goldSpokeAddress, 0n)
      ).toBeAllowed()
      await expect(
        erc20().attach(XAUt).approve(goldSpokeAddress, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(erc20().attach(XAUt).approve(stranger, 1n)).toBeForbidden()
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
    })

    it("approves USDC and USDT to the Spoke, including a reset to 0, not to a stranger", async () => {
      for (const token of [USDC, USDT]) {
        await expect(
          erc20().attach(token).approve(goldSpokeAddress, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(goldSpokeAddress, parseUnits("1", 6))
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, 1n)
        ).toBeForbidden()
      }
    })

    it("does not approve USDG to the Spoke", async () => {
      await expect(
        erc20().attach(USDG).approve(goldSpokeAddress, 1n)
      ).toBeForbidden()
    })

    it("borrows and repays USDC (1) and USDT (7) for the avatar", async () => {
      for (const id of [reserve.usdcCore, reserve.usdtCore]) {
        await expect(spoke().borrow(id, 1n, avatar.address)).toBeAllowed()
        await expect(spoke().repay(id, 1n, avatar.address)).toBeAllowed()
        await expect(
          spoke().repay(id, MaxUint256, avatar.address)
        ).toBeAllowed()
        await expect(spoke().borrow(id, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(spoke().repay(id, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("does not borrow or repay any other reserve (USDG 3, XAUt, other stablecoins)", async () => {
      for (const id of [reserve.xautCore, 2, 3, 4, 5, 6]) {
        await expect(spoke().borrow(id, 1n, avatar.address)).toBeForbidden()
        await expect(spoke().repay(id, 1n, avatar.address)).toBeForbidden()
      }
    })

    it("runs the whole v4 loop in order: supply, collateral, borrow, deposit, withdraw, repay, withdraw", async () => {
      await expect(
        erc20().attach(XAUt).approve(goldSpokeAddress, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        spoke().supply(reserve.xautCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().setUsingAsCollateral(reserve.xautCore, true, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().borrow(reserve.usdcCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(morpho.kpkUsdcYieldV2, 1n)
      ).toBeAllowed()
      await expect(
        vault(morpho.kpkUsdcYieldV2).deposit(1n, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(morpho.kpkUsdcYieldV2).withdraw(
          1n,
          avatar.address,
          avatar.address
        )
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(goldSpokeAddress, 1n)
      ).toBeAllowed()
      await expect(
        spoke().repay(reserve.usdcCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(reserve.xautCore, MaxUint256, avatar.address)
      ).toBeAllowed()
    })

    it("does not touch other reserves (stablecoin collateral)", async () => {
      const fail = Status.ParameterNotAllowed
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

    it("does not scope the user refresh calls, position managers or the other Spokes", async () => {
      await expect(
        spoke().updateUserDynamicConfig(avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(spoke().updateUserRiskPremium(avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        spoke().setUserPositionManager(stranger, true)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        kit.asMember.aaveV4.bluechipSpoke.supply(2, 1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("Morpho Vaults: deposit and withdraw USDC", () => {
    const vaults = [morpho.kpkUsdcYieldV2, morpho.kpkUsdcYieldRWA]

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
      "forbids redeem, mint and force deallocate on %s",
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
      }
    )

    it("does not touch the YO Ecosystem Vault, kpk USDC Prime v2, yoUSD Edge or a USDT vault", async () => {
      for (const v of [morpho.kpkYoEcosystem, morpho.kpkUsdcPrimeV2]) {
        await expect(
          erc20().attach(USDC).approve(v, parseUnits("1", 6))
        ).toBeForbidden()
        await expect(vault(v).deposit(1n, avatar.address)).toBeForbidden(
          Status.TargetAddressNotAllowed
        )
        await expect(
          vault(v).withdraw(1n, avatar.address, avatar.address)
        ).toBeForbidden(Status.TargetAddressNotAllowed)
      }
      await expect(erc20().attach(USDC).approve(yo.usdEdge, 1n)).toBeForbidden()
      await expect(
        vault(morpho.kpkUsdtPrimeV2).deposit(1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("Morpho Blue: XAUt / USDT market (77%)", () => {
    const morphoBlue = contracts.mainnet.morpho.morphoBlue
    const blue = () => kit.asMember.morpho.morphoBlue
    // 0xb7843fe78e7e7fd3106a1b939645367967d1f986c2e45edb8932ad1896450877
    const market = {
      loanToken: USDT,
      collateralToken: XAUt,
      oracle: "0xc7d1FE3fBe90e8f755250CA3Ce4d2aE50873d9dc",
      irm: morpho.adaptativeCurveIrm,
      lltv: "770000000000000000",
    }

    it("approves XAUt and USDT to Morpho Blue (from 0 too), not to a stranger", async () => {
      for (const token of [XAUt, USDT]) {
        await expect(
          erc20().attach(token).approve(morphoBlue, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(morphoBlue, parseUnits("1", 6))
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, parseUnits("1", 6))
        ).toBeForbidden()
      }
    })

    it("supplies and withdraws XAUt collateral, borrows and repays USDT, avatar only", async () => {
      await expect(
        blue().supplyCollateral(market, 1n, avatar.address, "0x")
      ).toBeAllowed()
      await expect(
        blue().borrow(market, 1n, 0n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        blue().repay(market, 1n, 0n, avatar.address, "0x")
      ).toBeAllowed()
      await expect(
        blue().withdrawCollateral(market, 1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("forbids a third-party onBehalf / receiver, callback data and the supply side", async () => {
      await expect(
        blue().supplyCollateral(market, 1n, stranger, "0x")
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().borrow(market, 1n, 0n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().borrow(market, 1n, 0n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().withdrawCollateral(market, 1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().withdrawCollateral(market, 1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().repay(market, 1n, 0n, avatar.address, "0x01")
      ).toBeForbidden()
      await expect(
        blue().supply(market, 1n, 0n, avatar.address, "0x")
      ).toBeForbidden()
    })

    it("forbids any other market (LLTV 94.5%, other loan or collateral token, other oracle)", async () => {
      for (const m of [
        { ...market, lltv: "945000000000000000" },
        { ...market, loanToken: USDC },
        { ...market, collateralToken: USDC },
        { ...market, oracle: morpho.oracleWbtcUsdt },
      ]) {
        await expect(
          blue().borrow(m, 1n, 0n, avatar.address, avatar.address)
        ).toBeForbidden()
      }
    })
  })

  describe("Morpho Vault - KPK USDT Yield (CARRY_TRADE_MANAGER)", () => {
    const v = morpho.kpkUsdtYield

    it("approves USDT to the vault (from 0 too), not to a stranger", async () => {
      await expect(erc20().attach(USDT).approve(v, 0n)).toBeAllowed()
      await expect(
        erc20().attach(USDT).approve(v, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDT).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("deposits and mints for the avatar only", async () => {
      await expect(vault(v).deposit(1n, avatar.address)).toBeAllowed()
      await expect(vault(v).mint(1n, avatar.address)).toBeAllowed()
      await expect(vault(v).deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(vault(v).mint(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("withdraws and redeems to the avatar, from the avatar only", async () => {
      await expect(
        vault(v).withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(v).redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(v).withdraw(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(v).withdraw(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(vault(v).redeem(1n, stranger, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(vault(v).redeem(1n, avatar.address, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("forbids force deallocate and USDC to this vault", async () => {
      await expect(
        vault(v).forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        erc20().attach(USDC).approve(v, parseUnits("1", 6))
      ).toBeForbidden()
    })
  })

  describe("CowSwap: XAUt, USDC and USDT, every pair both ways", () => {
    it("swaps XAUt and USDC both ways", async () => {
      await expect(cowOrder(XAUt, USDC)).toBeAllowed()
      await expect(cowOrder(USDC, XAUt)).toBeAllowed()
    })

    it("swaps USDC and USDT both ways", async () => {
      await expect(cowOrder(USDC, USDT)).toBeAllowed()
      await expect(cowOrder(USDT, USDC)).toBeAllowed()
    })

    it("swaps XAUt and USDT both ways, sell and buy orders", async () => {
      await expect(cowOrder(XAUt, USDT)).toBeAllowed()
      await expect(cowOrder(USDT, XAUt)).toBeAllowed()
      await expect(cowOrder(XAUt, USDT, "buy")).toBeAllowed()
      await expect(cowOrder(USDT, XAUt, "buy")).toBeAllowed()
    })

    it("does not swap anything involving USDG", async () => {
      await expect(cowOrder(USDC, USDG)).toBeForbidden()
      await expect(cowOrder(USDG, USDC)).toBeForbidden()
    })

    it("does not swap to a receiver other than the avatar", async () => {
      await expect(cowOrder(XAUt, USDC, "sell", stranger)).toBeForbidden()
      await expect(cowOrder(USDC, XAUt, "sell", stranger)).toBeForbidden()
      await expect(cowOrder(USDT, USDC, "sell", stranger)).toBeForbidden()
      await expect(cowOrder(XAUt, USDT, "sell", stranger)).toBeForbidden()
      await expect(cowOrder(USDT, XAUt, "sell", stranger)).toBeForbidden()
    })
  })

  describe("Merkl: claim for the avatar only", () => {
    it("claims for the avatar, not for a stranger or a mixed list", async () => {
      await expect(
        distributor().claim([parameters.avatar], [USDC], [1n], [[]])
      ).toBeAllowed()
      await expect(
        distributor().claim([stranger], [USDC], [1n], [[]])
      ).toBeForbidden()
      await expect(
        distributor().claim(
          [parameters.avatar, stranger],
          [USDC, USDC],
          [1n, 1n],
          [[], []]
        )
      ).toBeForbidden()
    })
  })

  describe("Aave v3 Core: XAUt collateral", () => {
    it("approves XAUt to the Pool, including a reset to 0, not to a stranger", async () => {
      await expect(erc20().attach(XAUt).approve(poolCoreV3, 0n)).toBeAllowed()
      await expect(
        erc20().attach(XAUt).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(erc20().attach(XAUt).approve(stranger, 1n)).toBeForbidden()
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

    it("does not switch eMode (MANAGER only)", async () => {
      await expect(pool().setUserEMode(43)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Aave v3 Core: USDC and USDT debt", () => {
    it("approves USDC and USDT to the Pool, including a reset to 0", async () => {
      for (const token of [USDC, USDT]) {
        await expect(
          erc20().attach(token).approve(poolCoreV3, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(poolCoreV3, parseUnits("1", 6))
        ).toBeAllowed()
      }
    })

    it("borrows and repays USDC and USDT for the avatar only", async () => {
      for (const token of [USDC, USDT]) {
        await expect(
          pool().borrow(token, 1n, 2, 0, avatar.address)
        ).toBeAllowed()
        await expect(pool().repay(token, 1n, 2, avatar.address)).toBeAllowed()
        await expect(pool().borrow(token, 1n, 2, 0, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(pool().repay(token, 1n, 2, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("does not borrow USDG or XAUt (same borrow assets as MANAGER)", async () => {
      for (const token of [USDG, XAUt]) {
        await expect(
          pool().borrow(token, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
    })

    it("does not supply or withdraw USDC on the Pool", async () => {
      await expect(pool().supply(USDC, 1n, avatar.address, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().withdraw(USDC, 1n, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("runs the whole v3 loop in order: supply, collateral, borrow, deposit, withdraw, repay, withdraw", async () => {
      await expect(
        erc20().attach(XAUt).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(pool().supply(XAUt, 1n, avatar.address, 0)).toBeAllowed()
      await expect(
        pool().setUserUseReserveAsCollateral(XAUt, true)
      ).toBeAllowed()
      await expect(pool().borrow(USDC, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(morpho.kpkUsdcYieldRWA, 1n)
      ).toBeAllowed()
      await expect(
        vault(morpho.kpkUsdcYieldRWA).deposit(1n, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(morpho.kpkUsdcYieldRWA).withdraw(
          1n,
          avatar.address,
          avatar.address
        )
      ).toBeAllowed()
      await expect(erc20().attach(USDC).approve(poolCoreV3, 1n)).toBeAllowed()
      await expect(pool().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
      await expect(
        pool().withdraw(XAUt, MaxUint256, avatar.address)
      ).toBeAllowed()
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
