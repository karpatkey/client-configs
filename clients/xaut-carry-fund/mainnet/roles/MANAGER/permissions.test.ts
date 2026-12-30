import { id, keccak256, parseUnits, toUtf8Bytes } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import {
  morpho,
  USDC,
  USDG,
  USDT,
  XAUt,
  yo as yoAddresses,
} from "@/addresses/eth"
import { aaveV4GoldReserve as reserve } from "../../addresses"
import { parameters } from "../../instances/main_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const erc20 = () => kit.asMember.weth
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
const yo = morpho.kpkYoEcosystem
const goldSpoke = contracts.mainnet.aaveV4.goldSpoke
const gold = () => kit.asMember.aaveV4.goldSpoke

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

describe("xaut-carry-fund mainnet MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v4 Gold Spoke: XAUt collateral, USDC / USDT debt", () => {
    it("approves XAUt, USDC and USDT to the Spoke, not to a stranger", async () => {
      for (const token of [XAUt, USDC, USDT]) {
        await expect(erc20().attach(token).approve(goldSpoke, 0n)).toBeAllowed()
        await expect(
          erc20().attach(token).approve(goldSpoke, parseUnits("1", 6))
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, parseUnits("1", 6))
        ).toBeForbidden()
      }
    })

    it("supplies, enables as collateral and withdraws XAUt (reserve 0) for the avatar only", async () => {
      await expect(
        gold().supply(reserve.xautCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        gold().setUsingAsCollateral(reserve.xautCore, true, avatar.address)
      ).toBeAllowed()
      await expect(
        gold().setUsingAsCollateral(reserve.xautCore, false, avatar.address)
      ).toBeAllowed()
      await expect(
        gold().withdraw(reserve.xautCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(gold().supply(reserve.xautCore, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        gold().setUsingAsCollateral(reserve.xautCore, true, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        gold().withdraw(reserve.xautCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("borrows and repays USDC and USDT for the avatar only", async () => {
      for (const id of [reserve.usdcCore, reserve.usdtCore]) {
        await expect(gold().borrow(id, 1n, avatar.address)).toBeAllowed()
        await expect(gold().repay(id, 1n, avatar.address)).toBeAllowed()
        await expect(gold().borrow(id, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(gold().repay(id, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("does not touch any other reserve, nor supply a stablecoin, borrow XAUt or use position managers", async () => {
      // 2 RLUSD, 3 USDG (not approved internally), 4 frxUSD, 5 EURC, 6 GHO
      for (const id of [2, 3, 4, 5, 6]) {
        await expect(gold().borrow(id, 1n, avatar.address)).toBeForbidden()
        await expect(gold().repay(id, 1n, avatar.address)).toBeForbidden()
        await expect(gold().supply(id, 1n, avatar.address)).toBeForbidden()
      }
      await expect(
        gold().supply(reserve.usdcCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        gold().withdraw(reserve.usdcCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        gold().borrow(reserve.xautCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(gold().setUserPositionManager(stranger, true)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("approves nothing for USDG (not approved internally)", async () => {
      await expect(
        erc20().attach(USDG).approve(goldSpoke, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("refreshes dynamic config and risk premium for the avatar only", async () => {
      await expect(gold().updateUserDynamicConfig(avatar.address)).toBeAllowed()
      await expect(gold().updateUserRiskPremium(avatar.address)).toBeAllowed()
      await expect(gold().updateUserDynamicConfig(stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(gold().updateUserRiskPremium(stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("does not scope the other Aave v4 Spokes", async () => {
      await expect(
        kit.asMember.aaveV4.bluechipSpoke.supply(2, 1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("Aave v3 Core: USDC and USDT debt", () => {
    const pool = () => kit.asMember.aaveV3.poolCoreV3
    const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3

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

    it("does not borrow USDG, XAUt or any other asset", async () => {
      for (const token of [USDG, XAUt]) {
        await expect(
          pool().borrow(token, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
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
      await expect(cowOrder(USDT, USDG)).toBeForbidden()
      await expect(cowOrder(XAUt, USDG)).toBeForbidden()
    })

    it("does not swap to a receiver other than the avatar", async () => {
      await expect(cowOrder(USDC, USDT, "sell", stranger)).toBeForbidden()
    })
  })

  describe("Legs not copied from the YO XAUt Carry Fund", () => {
    it("does not scope yoUSD Edge", async () => {
      await expect(
        erc20().attach(USDC).approve(yoAddresses.usdEdge, 1n)
      ).toBeForbidden()
      await expect(
        kit.asMember.yo.edgeVault
          .attach(yoAddresses.usdEdge)
          .deposit(1n, avatar.address)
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

  describe("Morpho Vault - YO Ecosystem Vault", () => {
    it("approves USDC to the vault, not to a stranger", async () => {
      await expect(
        erc20().attach(USDC).approve(yo, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("deposits for the avatar only", async () => {
      await expect(vault(yo).deposit(1n, avatar.address)).toBeAllowed()
      await expect(vault(yo).deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("withdraws and redeems to the avatar, from the avatar only", async () => {
      await expect(
        vault(yo).withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(yo).redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(yo).withdraw(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(yo).withdraw(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(yo).redeem(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(yo).redeem(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("force deallocates on behalf of the avatar only", async () => {
      await expect(
        vault(yo).forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(yo).forceDeallocate(stranger, "0x", 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("forbids mint and any other vault", async () => {
      await expect(vault(yo).mint(1n, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        vault(morpho.kpkUsdcPrimeV2).deposit(1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("Morpho Vault - KPK USDT Yield", () => {
    const usdtYield = morpho.kpkUsdtYield

    it("approves USDT to the vault, including a reset to 0, not to a stranger", async () => {
      await expect(erc20().attach(USDT).approve(usdtYield, 0n)).toBeAllowed()
      await expect(
        erc20().attach(USDT).approve(usdtYield, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDT).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("keeps the USDT approvals to the Gold Spoke and the Aave v3 Pool", async () => {
      for (const spender of [goldSpoke, contracts.mainnet.aaveV3.poolCoreV3]) {
        await expect(
          erc20().attach(USDT).approve(spender, parseUnits("1", 6))
        ).toBeAllowed()
      }
    })

    it("deposits and mints for the avatar only", async () => {
      await expect(vault(usdtYield).deposit(1n, avatar.address)).toBeAllowed()
      await expect(vault(usdtYield).mint(1n, avatar.address)).toBeAllowed()
      await expect(vault(usdtYield).deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(vault(usdtYield).mint(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("withdraws and redeems to the avatar, from the avatar only", async () => {
      await expect(
        vault(usdtYield).withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(usdtYield).redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(usdtYield).withdraw(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(usdtYield).withdraw(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(usdtYield).redeem(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(usdtYield).redeem(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("force deallocates on behalf of the avatar only", async () => {
      await expect(
        vault(usdtYield).forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(usdtYield).forceDeallocate(stranger, "0x", 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("forbids the other USDT vaults", async () => {
      for (const other of [morpho.kpkUsdtPrimeV1, morpho.kpkUsdtPrimeV2]) {
        await expect(vault(other).deposit(1n, avatar.address)).toBeForbidden(
          Status.TargetAddressNotAllowed
        )
        await expect(erc20().attach(USDT).approve(other, 1n)).toBeForbidden()
      }
    })
  })
})
