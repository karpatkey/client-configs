import {
  id,
  keccak256,
  parseUnits,
  toUtf8Bytes,
  ZeroAddress,
  ZeroHash,
} from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import {
  cbBTC,
  compoundV3,
  cowSwap,
  morpho,
  USDC,
  USDG,
  USDS,
  USDT,
  WBTC,
  yo,
} from "@/addresses/eth"
import { aaveV4BluechipReserve } from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

// Bluechip Spoke reserve 1 (WBTC, Prime Hub): not listed in addresses.ts, WBTC has its own fund
const wbtcPrime = 1

const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const curvePool = contracts.mainnet.curve.usdgUsdcPool

const erc20 = () => kit.asMember.weth
const bluechip = () => kit.asMember.aaveV4.bluechipSpoke
const pool = () => kit.asMember.aaveV3.poolCoreV3
const curve = () => kit.asMember.curve.usdgUsdcPool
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
  appData: string = keccak256(toUtf8Bytes("TEST"))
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

describe("cbbtc-carry-fund mainnet CARRY_TRADE_MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("A - cbBTC collateral on the Aave v4 Bluechip Spoke (reserve 2)", () => {
    const r = aaveV4BluechipReserve.cbbtcPrime

    it("approves cbBTC to the Spoke, including a reset to 0", async () => {
      await expect(
        erc20().attach(cbBTC).approve(bluechipSpoke, 0n)
      ).toBeAllowed()
      await expect(
        erc20().attach(cbBTC).approve(bluechipSpoke, parseUnits("1", 8))
      ).toBeAllowed()
    })

    it("supplies, enables as collateral and withdraws cbBTC for the avatar", async () => {
      await expect(bluechip().supply(r, 1n, avatar.address)).toBeAllowed()
      await expect(
        bluechip().setUsingAsCollateral(r, true, avatar.address)
      ).toBeAllowed()
      await expect(bluechip().withdraw(r, 1n, avatar.address)).toBeAllowed()
    })

    it("forbids disabling cbBTC as collateral", async () => {
      await expect(
        bluechip().setUsingAsCollateral(r, false, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("forbids WBTC (reserve 1) and acting for a third party", async () => {
      await expect(
        bluechip().supply(wbtcPrime, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        erc20().attach(WBTC).approve(bluechipSpoke, parseUnits("1", 8))
      ).toBeForbidden()
      await expect(bluechip().supply(r, 1n, stranger)).toBeForbidden()
      await expect(bluechip().withdraw(r, 1n, stranger)).toBeForbidden()
    })
  })

  describe("B - USDC (7) and USDG (11) debt on the Core Hub lines", () => {
    it("borrows and repays USDC Core (7) and USDG Core (11) for the avatar", async () => {
      await expect(
        erc20().attach(USDC).approve(bluechipSpoke, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDG).approve(bluechipSpoke, parseUnits("1", 6))
      ).toBeAllowed()
      for (const r of [
        aaveV4BluechipReserve.usdcCore,
        aaveV4BluechipReserve.usdgCore,
      ]) {
        await expect(bluechip().borrow(r, 1n, avatar.address)).toBeAllowed()
        await expect(bluechip().repay(r, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("forbids every other reserve: USDC Prime (4), frxUSD (8), BTC", async () => {
      for (const r of [
        aaveV4BluechipReserve.usdcPrime,
        aaveV4BluechipReserve.frxusdCore,
        aaveV4BluechipReserve.cbbtcPrime,
        wbtcPrime,
      ]) {
        await expect(bluechip().borrow(r, 1n, avatar.address)).toBeForbidden()
      }
      await expect(
        bluechip().repay(aaveV4BluechipReserve.usdcPrime, 1n, avatar.address)
      ).toBeForbidden()
    })

    it("forbids supplying a stablecoin and borrowing for a third party", async () => {
      await expect(
        bluechip().supply(aaveV4BluechipReserve.usdcCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        bluechip().borrow(aaveV4BluechipReserve.usdgCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("forbids position managers and multicall", async () => {
      await expect(
        bluechip().setUserPositionManager(stranger, true)
      ).toBeForbidden()
      await expect(bluechip().multicall([])).toBeForbidden()
    })
  })

  describe("C - Curve USDG/USDC atomic swap", () => {
    it("approves USDC and USDG to the pool", async () => {
      await expect(
        erc20().attach(USDC).approve(curvePool, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDG).approve(curvePool, parseUnits("1", 6))
      ).toBeAllowed()
    })

    it("swaps USDG -> USDC (0 -> 1) and USDC -> USDG (1 -> 0)", async () => {
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](0, 1, 1000000n, 0n)
      ).toBeAllowed()
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](1, 0, 1000000n, 0n)
      ).toBeAllowed()
    })

    it("forbids other coin indices and the receiver variant", async () => {
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](0, 0, 1n, 0n)
      ).toBeForbidden()
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](1, 1, 1n, 0n)
      ).toBeForbidden()
      await expect(
        curve()["exchange(int128,int128,uint256,uint256,address)"](
          1,
          0,
          1n,
          0n,
          avatar.address
        )
      ).toBeForbidden(Status.FunctionNotAllowed)
    })

    it("forbids adding or removing liquidity, other pools and other spenders", async () => {
      await expect(
        curve()["add_liquidity(uint256[],uint256)"]([1n, 1n], 0n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        kit.asMember.curve.rlUsdUsdcPool[
          "exchange(int128,int128,uint256,uint256)"
        ](1, 0, 1n, 0n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        erc20().attach(USDG).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(
        erc20().attach(USDT).approve(curvePool, parseUnits("1", 6))
      ).toBeForbidden()
    })
  })

  describe("D - kpk USDC Yield v2 and kpk USDC Yield RWA", () => {
    const vaults = [morpho.kpkUsdcYieldV2, morpho.kpkUsdcYieldRWA]

    it("approves USDC, deposits and withdraws for the avatar on both vaults", async () => {
      for (const v of vaults) {
        await expect(
          erc20().attach(USDC).approve(v, parseUnits("1", 6))
        ).toBeAllowed()
        await expect(vault(v).deposit(1n, avatar.address)).toBeAllowed()
        await expect(
          vault(v).withdraw(1n, avatar.address, avatar.address)
        ).toBeAllowed()
      }
    })

    it("forbids withdrawing to or depositing for a third party", async () => {
      for (const v of vaults) {
        await expect(
          vault(v).withdraw(1n, stranger, avatar.address)
        ).toBeForbidden()
        await expect(vault(v).deposit(1n, stranger)).toBeForbidden()
      }
    })

    it("force deallocates on both vaults on behalf of the avatar only", async () => {
      for (const v of vaults) {
        await expect(
          vault(v).forceDeallocate(stranger, "0x", 1n, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(v).forceDeallocate(stranger, "0x", 1n, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
      }
    })

    it("forbids any other vault", async () => {
      await expect(
        vault(morpho.kpkUsdcPrimeV2).deposit(1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("E - CowSwap USDG <-> USDC", () => {
    it("approves USDC and USDG to the GPv2 vault relayer", async () => {
      await expect(
        erc20().attach(USDC).approve(cowSwap.gpv2VaultRelayer, 1000000n)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDG).approve(cowSwap.gpv2VaultRelayer, 1000000n)
      ).toBeAllowed()
    })

    it("signs sell and buy orders both ways", async () => {
      await expect(cowOrder(USDG, USDC)).toBeAllowed()
      await expect(cowOrder(USDC, USDG)).toBeAllowed()
      await expect(cowOrder(USDC, USDG, "buy")).toBeAllowed()
    })

    it("forbids any other pair", async () => {
      await expect(cowOrder(USDG, cbBTC)).toBeForbidden()
      await expect(cowOrder(cbBTC, USDC)).toBeForbidden()
      await expect(cowOrder(USDC, USDT)).toBeForbidden()
    })
  })

  describe("E2 - CowSwap USDC -> cbBTC (CTM surplus sweep)", () => {
    it("signs sell and buy orders with the pinned appData, fee 0 and the avatar as receiver", async () => {
      await expect(
        cowOrder(USDC, cbBTC, "sell", avatar.address, 0, sweepAppData)
      ).toBeAllowed()
      await expect(
        cowOrder(USDC, cbBTC, "buy", avatar.address, 0, sweepAppData)
      ).toBeAllowed()
    })

    it("forbids any other appData on USDC -> cbBTC: a partner fee, ZeroHash, another hash", async () => {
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
          cowOrder(USDC, cbBTC, "sell", avatar.address, 0, appData)
        ).toBeForbidden()
      }
    })

    it("forbids a fee, a third-party receiver and the zero address as receiver", async () => {
      await expect(
        cowOrder(USDC, cbBTC, "sell", avatar.address, 1, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDC, cbBTC, "sell", stranger, 0, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDC, cbBTC, "sell", ZeroAddress, 0, sweepAppData)
      ).toBeForbidden()
    })

    it("forbids cbBTC -> USDC (one way), any other buy token and the other BTC wrapper", async () => {
      await expect(
        cowOrder(cbBTC, USDC, "sell", avatar.address, 0, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(cbBTC, USDC, "buy", avatar.address, 0, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDC, WBTC, "sell", avatar.address, 0, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDC, USDT, "sell", avatar.address, 0, sweepAppData)
      ).toBeForbidden()
      await expect(
        cowOrder(USDT, cbBTC, "sell", avatar.address, 0, sweepAppData)
      ).toBeForbidden()
    })
  })

  describe("F - Aave v3 Core (venue_kind: aave_v3): cbBTC collateral, USDC debt", () => {
    it("approves cbBTC and USDC to the Pool, and to no one else", async () => {
      await expect(
        erc20().attach(cbBTC).approve(poolCoreV3, parseUnits("1", 8))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(cbBTC).approve(stranger, parseUnits("1", 8))
      ).toBeForbidden()
    })

    it("supplies, enables as collateral and withdraws cbBTC for the avatar", async () => {
      await expect(pool().supply(cbBTC, 1n, avatar.address, 0)).toBeAllowed()
      await expect(
        pool().setUserUseReserveAsCollateral(cbBTC, true)
      ).toBeAllowed()
      await expect(pool().withdraw(cbBTC, 1n, avatar.address)).toBeAllowed()
    })

    it("forbids disabling cbBTC as collateral, WBTC and acting for a third party", async () => {
      await expect(
        pool().setUserUseReserveAsCollateral(cbBTC, false)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(pool().supply(WBTC, 1n, avatar.address, 0)).toBeForbidden()
      await expect(pool().supply(cbBTC, 1n, stranger, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().withdraw(cbBTC, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("borrows and repays USDC for the avatar", async () => {
      await expect(pool().borrow(USDC, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(pool().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
    })

    it("forbids other debt assets, supplying a stablecoin and borrowing or repaying for a third party", async () => {
      await expect(
        pool().borrow(USDT, 1n, 2, 0, avatar.address)
      ).toBeForbidden()
      await expect(
        pool().borrow(USDG, 1n, 2, 0, avatar.address)
      ).toBeForbidden()
      await expect(pool().supply(USDC, 1n, avatar.address, 0)).toBeForbidden()
      await expect(pool().borrow(USDC, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().repay(USDC, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })
  })

  describe("G - Compound v3 Institutional (ciUSDCv3): cbBTC collateral, USDC debt", () => {
    it("approves cbBTC and USDC to the Comet, and WBTC not", async () => {
      await expect(
        erc20().attach(cbBTC).approve(compoundV3.ciUSDCv3, parseUnits("1", 8))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(compoundV3.ciUSDCv3, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(WBTC).approve(compoundV3.ciUSDCv3, parseUnits("1", 8))
      ).toBeForbidden()
    })

    it("supplies cbBTC collateral and repays: supply(cbBTC / USDC)", async () => {
      await expect(comet().supply(cbBTC, 1n)).toBeAllowed()
      await expect(comet().supply(USDC, parseUnits("1", 6))).toBeAllowed()
    })

    it("withdraws cbBTC collateral and borrows: withdraw(cbBTC / USDC)", async () => {
      await expect(comet().withdraw(cbBTC, 1n)).toBeAllowed()
      await expect(comet().withdraw(USDC, parseUnits("1", 6))).toBeAllowed()
    })

    it("forbids WBTC", async () => {
      await expect(comet().supply(WBTC, 1n)).toBeForbidden(Status.OrViolation)
      await expect(comet().withdraw(WBTC, 1n)).toBeForbidden(Status.OrViolation)
    })

    it("forbids the To / From variants, manager delegation and transfers", async () => {
      await expect(comet().supplyTo(stranger, cbBTC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        comet().supplyFrom(avatar.address, stranger, cbBTC, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(comet().withdrawTo(stranger, USDC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        comet().withdrawFrom(avatar.address, stranger, USDC, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(comet().allow(stranger, true)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(comet().transferAsset(stranger, cbBTC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("forbids the Comet on the main cUSDCv3 market", async () => {
      await expect(
        kit.asMember.compoundV3.comet.supply(cbBTC, 1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("H - KPK-curated YO Ecosystem Vault (Morpho V2, USDC)", () => {
    const yo = () => vault(morpho.kpkYoEcosystem)

    it("approves USDC to the vault, not to a stranger", async () => {
      await expect(
        erc20().attach(USDC).approve(morpho.kpkYoEcosystem, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("deposits, withdraws and redeems for the avatar", async () => {
      await expect(yo().deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        yo().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        yo().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("forbids a stranger receiver or owner", async () => {
      await expect(yo().deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(yo().withdraw(1n, stranger, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(yo().withdraw(1n, avatar.address, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(yo().redeem(1n, stranger, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(yo().redeem(1n, avatar.address, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("force deallocates on behalf of the avatar only", async () => {
      await expect(
        yo().forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        yo().forceDeallocate(stranger, "0x", 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("forbids a stranger vault", async () => {
      await expect(vault(stranger).deposit(1n, avatar.address)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
    })
  })

  describe("yoUSD Edge (YO Protocol, USDC): deposit and requestRedeem", () => {
    const edge = () => kit.asMember.yo.edgeVault.attach(yo.usdEdge)

    it("approves USDC to the vault, deposits and requests a redeem for the avatar", async () => {
      await expect(
        erc20().attach(USDC).approve(yo.usdEdge, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(edge().deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        edge().requestRedeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("forbids a stranger receiver or owner", async () => {
      await expect(edge().deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        edge().requestRedeem(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        edge().requestRedeem(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("cannot redeem, mint or withdraw", async () => {
      await expect(
        edge().redeem(1n, avatar.address, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(edge().mint(1n, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        edge().withdraw(1n, avatar.address, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("I - Morpho Blue (venue_kind: morpho_market): the USDC/cbBTC 86% market", () => {
    const morphoBlue = contracts.mainnet.morpho.morphoBlue
    const blue = () => kit.asMember.morpho.morphoBlue
    const usdcCbBtc = {
      // 0x64d65c9a2d91c36d56fbc42d69e979335320169b3df63bf92789e2c8883fcc64
      loanToken: USDC,
      collateralToken: cbBTC,
      oracle: morpho.oracleCbBtcUsdc,
      irm: morpho.adaptativeCurveIrm,
      lltv: "860000000000000000",
    }

    it("approves cbBTC and USDC to Morpho Blue, and to no one else", async () => {
      for (const [token, decimals] of [
        [cbBTC, 8],
        [USDC, 6],
      ] as const) {
        await expect(
          erc20().attach(token).approve(morphoBlue, parseUnits("1", decimals))
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(morphoBlue, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, parseUnits("1", decimals))
        ).toBeForbidden()
      }
    })

    it("supplies / withdraws cbBTC and borrows / repays USDC for the avatar", async () => {
      await expect(
        blue().supplyCollateral(usdcCbBtc, 1n, avatar.address, "0x")
      ).toBeAllowed()
      await expect(
        blue().borrow(usdcCbBtc, 1n, 0n, avatar.address, avatar.address)
      ).toBeAllowed()
      // repay by assets, and by shares (the automation names the borrow shares for a full repay)
      await expect(
        blue().repay(usdcCbBtc, 1n, 0n, avatar.address, "0x")
      ).toBeAllowed()
      await expect(
        blue().repay(usdcCbBtc, 0n, 1n, avatar.address, "0x")
      ).toBeAllowed()
      await expect(
        blue().withdrawCollateral(usdcCbBtc, 1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("forbids a third-party onBehalf or receiver, and callback data", async () => {
      await expect(
        blue().borrow(usdcCbBtc, 1n, 0n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().borrow(usdcCbBtc, 1n, 0n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().withdrawCollateral(usdcCbBtc, 1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().withdrawCollateral(usdcCbBtc, 1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().supplyCollateral(usdcCbBtc, 1n, stranger, "0x")
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().repay(usdcCbBtc, 1n, 0n, stranger, "0x")
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        blue().supplyCollateral(usdcCbBtc, 1n, avatar.address, "0x01")
      ).toBeForbidden()
      await expect(
        blue().repay(usdcCbBtc, 1n, 0n, avatar.address, "0x01")
      ).toBeForbidden()
    })

    it("forbids any other market: USDT/cbBTC, USDC/WBTC, a wrong oracle or LLTV", async () => {
      const others = [
        // USDT/cbBTC (86%): MANAGER allows it, this role does not
        {
          ...usdcCbBtc,
          loanToken: USDT,
          oracle: "0x9F983115741D0F7F2EAE07831415057AD3de34d2",
        },
        // USDC/WBTC (86%): WBTC has its own fund
        { ...usdcCbBtc, collateralToken: WBTC, oracle: morpho.oracleWbtcUsdc },
        { ...usdcCbBtc, oracle: morpho.oracleWbtcUsdc },
        { ...usdcCbBtc, lltv: "915000000000000000" },
      ]
      for (const m of others) {
        await expect(
          blue().supplyCollateral(m, 1n, avatar.address, "0x")
        ).toBeForbidden()
        await expect(
          blue().borrow(m, 1n, 0n, avatar.address, avatar.address)
        ).toBeForbidden()
        await expect(
          blue().repay(m, 1n, 0n, avatar.address, "0x")
        ).toBeForbidden()
        await expect(
          blue().withdrawCollateral(m, 1n, avatar.address, avatar.address)
        ).toBeForbidden()
      }
    })

    it("forbids the other Morpho Blue calls: supply, withdraw and authorization", async () => {
      await expect(
        blue().supply(usdcCbBtc, 1n, 0n, avatar.address, "0x")
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        blue().withdraw(usdcCbBtc, 1n, 0n, avatar.address, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(blue().setAuthorization(stranger, true)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("J - Spark (venue_kind: spark): cbBTC collateral, USDC debt", () => {
    const spark = () => kit.asMember.spark.poolV3
    const sparkPool = contracts.mainnet.spark.poolV3

    it("approves cbBTC and USDC to the Pool, and to no one else", async () => {
      for (const [token, decimals] of [
        [cbBTC, 8],
        [USDC, 6],
      ] as const) {
        await expect(
          erc20().attach(token).approve(sparkPool, parseUnits("1", decimals))
        ).toBeAllowed()
        await expect(erc20().attach(token).approve(sparkPool, 0n)).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, parseUnits("1", decimals))
        ).toBeForbidden()
      }
      for (const [token, decimals] of [
        [USDS, 18],
        [USDT, 6],
        [WBTC, 8],
      ] as const) {
        await expect(
          erc20().attach(token).approve(sparkPool, parseUnits("1", decimals))
        ).toBeForbidden()
      }
    })

    it("supplies, enables as collateral and withdraws cbBTC for the avatar", async () => {
      await expect(spark().supply(cbBTC, 1n, avatar.address, 0)).toBeAllowed()
      await expect(
        spark().setUserUseReserveAsCollateral(cbBTC, true)
      ).toBeAllowed()
      await expect(spark().withdraw(cbBTC, 1n, avatar.address)).toBeAllowed()
    })

    it("forbids disabling cbBTC as collateral, other collateral and a third party", async () => {
      await expect(
        spark().setUserUseReserveAsCollateral(cbBTC, false)
      ).toBeForbidden(Status.ParameterNotAllowed)
      for (const asset of [WBTC, USDC]) {
        await expect(
          spark().setUserUseReserveAsCollateral(asset, true)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          spark().supply(asset, 1n, avatar.address, 0)
        ).toBeForbidden()
        await expect(
          spark().withdraw(asset, 1n, avatar.address)
        ).toBeForbidden()
      }
      await expect(spark().supply(cbBTC, 1n, stranger, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(spark().withdraw(cbBTC, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("borrows and repays USDC for the avatar", async () => {
      await expect(spark().borrow(USDC, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(spark().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
    })

    it("forbids USDT, USDS and other debt assets, and borrowing or repaying for a third party", async () => {
      for (const asset of [USDT, USDS, USDG, cbBTC]) {
        await expect(
          spark().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
        await expect(
          spark().repay(asset, 1n, 2, avatar.address)
        ).toBeForbidden()
      }
      await expect(spark().borrow(USDC, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(spark().repay(USDC, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("forbids e-mode switching", async () => {
      await expect(spark().setUserEMode(1)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })
})
