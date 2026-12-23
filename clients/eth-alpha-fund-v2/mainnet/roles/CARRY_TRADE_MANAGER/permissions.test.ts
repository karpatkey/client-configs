import { id, keccak256, parseUnits, toUtf8Bytes } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import {
  compoundV3,
  cowSwap,
  DAI,
  GHO,
  morpho,
  USDC,
  USDG,
  USDS,
  USDT,
  weETH,
  WETH,
  wstETH,
} from "@/addresses/eth"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
} from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const bluechipSpokeAddress = contracts.mainnet.aaveV4.bluechipSpoke
const mainSpokeAddress = contracts.mainnet.aaveV4.mainSpoke
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const curvePool = contracts.mainnet.curve.usdgUsdcPool

const erc20 = () => kit.asMember.weth
const bluechipSpoke = () => kit.asMember.aaveV4.bluechipSpoke
const mainSpoke = () => kit.asMember.aaveV4.mainSpoke
const pool = () => kit.asMember.aaveV3.poolCoreV3
const curve = () => kit.asMember.curve.usdgUsdcPool
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
const comet = (address: string) => kit.asMember.compoundV3.comet.attach(address)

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

describe("eth-alpha-fund-v2 mainnet CARRY_TRADE_MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("A - Aave v3 Core (venue_kind: aave_v3): wstETH / weETH collateral, USDC / WETH debt", () => {
    it("approves wstETH, weETH, USDC and WETH to the Pool, and to no one else", async () => {
      for (const [token, decimals] of [
        [wstETH, 18],
        [weETH, 18],
        [USDC, 6],
        [WETH, 18],
      ] as const) {
        await expect(
          erc20().attach(token).approve(poolCoreV3, parseUnits("1", decimals))
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(poolCoreV3, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, parseUnits("1", decimals))
        ).toBeForbidden()
      }
      await expect(
        erc20().attach(USDT).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("supplies, enables as collateral and withdraws wstETH / weETH for the avatar", async () => {
      for (const token of [wstETH, weETH]) {
        await expect(pool().supply(token, 1n, avatar.address, 0)).toBeAllowed()
        await expect(
          pool().setUserUseReserveAsCollateral(token, true)
        ).toBeAllowed()
        await expect(pool().withdraw(token, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("forbids disabling collateral, other assets and acting for a third party", async () => {
      for (const token of [wstETH, weETH]) {
        await expect(
          pool().setUserUseReserveAsCollateral(token, false)
        ).toBeForbidden()
        await expect(pool().supply(token, 1n, stranger, 0)).toBeForbidden()
        await expect(pool().withdraw(token, 1n, stranger)).toBeForbidden()
      }
      await expect(
        pool().setUserUseReserveAsCollateral(USDC, true)
      ).toBeForbidden()
      await expect(pool().supply(WETH, 1n, avatar.address, 0)).toBeForbidden()
      await expect(pool().supply(USDC, 1n, avatar.address, 0)).toBeForbidden()
    })

    it("borrows and repays USDC and WETH for the avatar", async () => {
      for (const asset of [USDC, WETH]) {
        await expect(
          pool().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeAllowed()
        await expect(pool().repay(asset, 1n, 2, avatar.address)).toBeAllowed()
      }
    })

    it("forbids USDT, GHO, USDG and LST debt, and borrowing or repaying for a third party", async () => {
      for (const asset of [USDT, GHO, USDG, wstETH]) {
        await expect(
          pool().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
        await expect(pool().repay(asset, 1n, 2, avatar.address)).toBeForbidden()
      }
      await expect(pool().borrow(USDC, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().repay(USDC, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().borrow(WETH, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().repay(WETH, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("sets E-mode 0 or 1 only", async () => {
      await expect(pool().setUserEMode(0)).toBeAllowed()
      await expect(pool().setUserEMode(1)).toBeAllowed()
      for (const category of [2, 3, 26]) {
        await expect(pool().setUserEMode(category)).toBeForbidden(
          Status.OrViolation
        )
      }
    })
  })

  describe("A2 - Aave v3 Prime (venue_kind: aave_v3): wstETH collateral, USDC / WETH debt", () => {
    const prime = () => kit.asMember.aaveV3.poolPrimeV3
    const primePool = contracts.mainnet.aaveV3.poolPrimeV3

    it("approves wstETH, USDC and WETH to the Prime Pool, not weETH or a stranger", async () => {
      for (const token of [wstETH, USDC, WETH]) {
        await expect(erc20().attach(token).approve(primePool, 1n)).toBeAllowed()
        await expect(erc20().attach(token).approve(primePool, 0n)).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, 1n)
        ).toBeForbidden()
      }
      await expect(erc20().attach(weETH).approve(primePool, 1n)).toBeForbidden()
    })

    it("supplies, enables as collateral and withdraws wstETH for the avatar", async () => {
      await expect(prime().supply(wstETH, 1n, avatar.address, 0)).toBeAllowed()
      await expect(
        prime().setUserUseReserveAsCollateral(wstETH, true)
      ).toBeAllowed()
      await expect(prime().withdraw(wstETH, 1n, avatar.address)).toBeAllowed()
    })

    it("forbids disabling collateral, weETH, a stablecoin supply and a third party", async () => {
      await expect(
        prime().setUserUseReserveAsCollateral(wstETH, false)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(prime().supply(weETH, 1n, avatar.address, 0)).toBeForbidden()
      await expect(prime().supply(USDC, 1n, avatar.address, 0)).toBeForbidden()
      await expect(prime().supply(wstETH, 1n, stranger, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(prime().withdraw(wstETH, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("borrows and repays USDC and WETH for the avatar only", async () => {
      for (const asset of [USDC, WETH]) {
        await expect(
          prime().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeAllowed()
        await expect(prime().repay(asset, 1n, 2, avatar.address)).toBeAllowed()
        await expect(prime().borrow(asset, 1n, 2, 0, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(prime().repay(asset, 1n, 2, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("forbids any other debt asset", async () => {
      for (const asset of [USDT, GHO, USDG, wstETH]) {
        await expect(
          prime().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
    })

    it("sets E-mode 0 or 1 only", async () => {
      await expect(prime().setUserEMode(0)).toBeAllowed()
      await expect(prime().setUserEMode(1)).toBeAllowed()
      await expect(prime().setUserEMode(2)).toBeForbidden(Status.OrViolation)
    })
  })

  describe("B - Aave v4 Bluechip Spoke: wstETH Prime (3) collateral", () => {
    const r = bluechip.wstethPrime

    it("approves wstETH, USDC and USDG to the Spoke, not weETH or a stranger", async () => {
      for (const token of [wstETH, USDC, USDG]) {
        await expect(
          erc20().attach(token).approve(bluechipSpokeAddress, 1n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(bluechipSpokeAddress, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, 1n)
        ).toBeForbidden()
      }
      await expect(
        erc20().attach(weETH).approve(bluechipSpokeAddress, 1n)
      ).toBeForbidden()
    })

    it("supplies, enables as collateral and withdraws wstETH for the avatar", async () => {
      await expect(bluechipSpoke().supply(r, 1n, avatar.address)).toBeAllowed()
      await expect(
        bluechipSpoke().setUsingAsCollateral(r, true, avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().withdraw(r, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("forbids disabling the collateral and acting for a third party", async () => {
      await expect(
        bluechipSpoke().setUsingAsCollateral(r, false, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        bluechipSpoke().setUsingAsCollateral(r, true, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(bluechipSpoke().supply(r, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(bluechipSpoke().withdraw(r, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("forbids supplying a stablecoin reserve or any other reserve", async () => {
      for (const other of [0, 1, 2, bluechip.usdcPrime, bluechip.usdcCore]) {
        await expect(
          bluechipSpoke().supply(other, 1n, avatar.address)
        ).toBeForbidden()
        await expect(
          bluechipSpoke().setUsingAsCollateral(other, true, avatar.address)
        ).toBeForbidden()
      }
    })
  })

  describe("C - Aave v4 Bluechip Spoke: USDC Prime (4), USDC Core (7), USDG Core (11) debt", () => {
    const debt = [bluechip.usdcPrime, bluechip.usdcCore, bluechip.usdgCore]

    it("borrows and repays each line for the avatar", async () => {
      for (const r of debt) {
        await expect(
          bluechipSpoke().borrow(r, 1n, avatar.address)
        ).toBeAllowed()
        await expect(bluechipSpoke().repay(r, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("forbids borrowing or repaying for a third party", async () => {
      for (const r of debt) {
        await expect(bluechipSpoke().borrow(r, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(bluechipSpoke().repay(r, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("forbids borrowing wstETH or any unlisted reserve", async () => {
      for (const r of [bluechip.wstethPrime, 8]) {
        await expect(
          bluechipSpoke().borrow(r, 1n, avatar.address)
        ).toBeForbidden()
        await expect(
          bluechipSpoke().repay(r, 1n, avatar.address)
        ).toBeForbidden()
      }
    })

    it("forbids position managers and multicall", async () => {
      await expect(
        bluechipSpoke().setUserPositionManager(stranger, true)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(bluechipSpoke().multicall([])).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("D - Aave v4 Main Spoke: wstETH (1) / weETH (2) collateral", () => {
    const collateral = [main.wstethCore, main.weethCore]

    it("approves wstETH, weETH, USDC, USDG and WETH to the Spoke, not USDT or a stranger", async () => {
      for (const token of [wstETH, weETH, USDC, USDG, WETH]) {
        await expect(
          erc20().attach(token).approve(mainSpokeAddress, 1n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(mainSpokeAddress, 0n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(USDT).approve(mainSpokeAddress, 1n)
      ).toBeForbidden()
      await expect(erc20().attach(weETH).approve(stranger, 1n)).toBeForbidden()
    })

    it("supplies, enables as collateral and withdraws each LST for the avatar", async () => {
      for (const r of collateral) {
        await expect(mainSpoke().supply(r, 1n, avatar.address)).toBeAllowed()
        await expect(
          mainSpoke().setUsingAsCollateral(r, true, avatar.address)
        ).toBeAllowed()
        await expect(mainSpoke().withdraw(r, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("forbids disabling the collateral and acting for a third party", async () => {
      for (const r of collateral) {
        await expect(
          mainSpoke().setUsingAsCollateral(r, false, avatar.address)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          mainSpoke().setUsingAsCollateral(r, true, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(mainSpoke().supply(r, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(mainSpoke().withdraw(r, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("forbids supplying WETH (0) or a stablecoin reserve", async () => {
      for (const r of [main.wethCore, main.usdcCore, main.usdgCore]) {
        await expect(mainSpoke().supply(r, 1n, avatar.address)).toBeForbidden()
        await expect(
          mainSpoke().setUsingAsCollateral(r, true, avatar.address)
        ).toBeForbidden()
      }
    })
  })

  describe("E - Aave v4 Main Spoke: USDC (7) / USDG (11) / WETH (0) debt", () => {
    const debt = [main.usdcCore, main.usdgCore, main.wethCore]

    it("borrows and repays each line for the avatar", async () => {
      for (const r of debt) {
        await expect(mainSpoke().borrow(r, 1n, avatar.address)).toBeAllowed()
        await expect(mainSpoke().repay(r, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("forbids borrowing or repaying for a third party", async () => {
      for (const r of debt) {
        await expect(mainSpoke().borrow(r, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(mainSpoke().repay(r, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("forbids borrowing an LST or an unlisted reserve", async () => {
      for (const r of [main.wstethCore, main.weethCore, 8]) {
        await expect(mainSpoke().borrow(r, 1n, avatar.address)).toBeForbidden()
      }
    })

    it("forbids position managers, multicall and the risk-premium refresh", async () => {
      await expect(
        mainSpoke().setUserPositionManager(stranger, true)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(mainSpoke().multicall([])).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        mainSpoke().updateUserRiskPremium(avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("F - Compound v3 Institutional (ciUSDCv3): wstETH collateral, USDC debt", () => {
    const ci = () => comet(compoundV3.ciUSDCv3)

    it("approves wstETH and USDC to the Comet, not weETH", async () => {
      await expect(
        erc20().attach(wstETH).approve(compoundV3.ciUSDCv3, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(compoundV3.ciUSDCv3, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(weETH).approve(compoundV3.ciUSDCv3, 1n)
      ).toBeForbidden()
    })

    it("supplies and withdraws wstETH (collateral) and USDC (repay / borrow)", async () => {
      for (const token of [wstETH, USDC]) {
        await expect(ci().supply(token, 1n)).toBeAllowed()
        await expect(ci().withdraw(token, 1n)).toBeAllowed()
      }
    })

    it("forbids weETH and WETH", async () => {
      for (const token of [weETH, WETH]) {
        await expect(ci().supply(token, 1n)).toBeForbidden(Status.OrViolation)
        await expect(ci().withdraw(token, 1n)).toBeForbidden(Status.OrViolation)
      }
    })

    it("forbids the To / From variants, manager delegation and transfers", async () => {
      await expect(ci().supplyTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        ci().supplyFrom(avatar.address, stranger, wstETH, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(ci().withdrawTo(stranger, USDC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        ci().withdrawFrom(avatar.address, stranger, USDC, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(ci().allow(stranger, true)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(ci().transferAsset(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("G - Compound v3 USDC Market (cUSDCv3): wstETH / weETH collateral, USDC debt", () => {
    const cu = () => comet(contracts.mainnet.compoundV3.cUsdcV3)

    it("approves wstETH, weETH and USDC to the Comet, not WETH", async () => {
      for (const token of [wstETH, weETH, USDC]) {
        await expect(
          erc20()
            .attach(token)
            .approve(contracts.mainnet.compoundV3.cUsdcV3, 1n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(WETH).approve(contracts.mainnet.compoundV3.cUsdcV3, 1n)
      ).toBeForbidden()
    })

    it("supplies and withdraws wstETH / weETH (collateral) and USDC (repay / borrow)", async () => {
      for (const token of [wstETH, weETH, USDC]) {
        await expect(cu().supply(token, 1n)).toBeAllowed()
        await expect(cu().withdraw(token, 1n)).toBeAllowed()
      }
    })

    it("forbids other assets, the To / From variants and transfers", async () => {
      await expect(cu().supply(WETH, 1n)).toBeForbidden(Status.OrViolation)
      await expect(cu().withdraw(USDT, 1n)).toBeForbidden(Status.OrViolation)
      await expect(cu().supplyTo(stranger, weETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(cu().withdrawTo(stranger, USDC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(cu().transferAsset(stranger, weETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("H - Curve USDG/USDC: not granted (USDC <-> USDG goes through CowSwap)", () => {
    it("does not approve USDC or USDG to the pool", async () => {
      await expect(
        erc20().attach(USDC).approve(curvePool, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(
        erc20().attach(USDG).approve(curvePool, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("does not swap on the pool in either direction", async () => {
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](0, 1, 1000000n, 0n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](1, 0, 1000000n, 0n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("I - Morpho vaults: kpk ETH Yield v2, kpk USDC Prime v2, Yield v2 and Yield RWA", () => {
    const vaults = [
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcPrimeV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ]

    it("approves USDC to each USDC vault, including a reset to 0, and not WETH", async () => {
      for (const v of vaults.slice(1)) {
        await expect(
          erc20().attach(USDC).approve(v, parseUnits("1", 6))
        ).toBeAllowed()
        await expect(erc20().attach(USDC).approve(v, 0n)).toBeAllowed()
        await expect(erc20().attach(WETH).approve(v, 1n)).toBeForbidden()
      }
    })

    it("approves WETH to kpk ETH Yield v2, not USDC", async () => {
      const v = morpho.kpkEthYieldV2
      await expect(
        erc20().attach(WETH).approve(v, parseUnits("1", 18))
      ).toBeAllowed()
      await expect(erc20().attach(WETH).approve(v, 0n)).toBeAllowed()
      await expect(erc20().attach(USDC).approve(v, 1n)).toBeForbidden()
      await expect(erc20().attach(WETH).approve(stranger, 1n)).toBeForbidden()
    })

    it("deposits, withdraws and redeems for the avatar", async () => {
      for (const v of vaults) {
        await expect(vault(v).deposit(1n, avatar.address)).toBeAllowed()
        await expect(
          vault(v).withdraw(1n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(v).redeem(1n, avatar.address, avatar.address)
        ).toBeAllowed()
      }
    })

    it("forbids a third-party receiver or owner", async () => {
      for (const v of vaults) {
        await expect(vault(v).deposit(1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(
          vault(v).withdraw(1n, stranger, avatar.address)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          vault(v).withdraw(1n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          vault(v).redeem(1n, stranger, avatar.address)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          vault(v).redeem(1n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
      }
    })

    it("force deallocates on ETH Yield v2, USDC Yield v2 and Yield RWA for the avatar only", async () => {
      for (const v of [
        morpho.kpkEthYieldV2,
        morpho.kpkUsdcYieldV2,
        morpho.kpkUsdcYieldRWA,
      ]) {
        await expect(
          vault(v).forceDeallocate(stranger, "0x", 1n, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(v).forceDeallocate(stranger, "0x", 1n, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
      }
    })

    it("forbids force deallocate on Prime v2", async () => {
      await expect(
        vault(morpho.kpkUsdcPrimeV2).forceDeallocate(
          stranger,
          "0x",
          1n,
          avatar.address
        )
      ).toBeForbidden(Status.FunctionNotAllowed)
    })

    it("forbids every other kpk vault", async () => {
      for (const v of [morpho.kpkUsdcPrimeV1, morpho.kpkYoEcosystem]) {
        await expect(vault(v).deposit(1n, avatar.address)).toBeForbidden(
          Status.TargetAddressNotAllowed
        )
      }
    })
  })

  describe("J - CowSwap USDG <-> USDC", () => {
    it("approves USDC and USDG to the GPv2 vault relayer, not WETH", async () => {
      await expect(
        erc20().attach(USDC).approve(cowSwap.gpv2VaultRelayer, 1000000n)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDG).approve(cowSwap.gpv2VaultRelayer, 1000000n)
      ).toBeAllowed()
      await expect(
        erc20().attach(WETH).approve(cowSwap.gpv2VaultRelayer, 1000000n)
      ).toBeForbidden()
    })

    it("signs sell and buy orders both ways", async () => {
      await expect(cowOrder(USDG, USDC)).toBeAllowed()
      await expect(cowOrder(USDC, USDG)).toBeAllowed()
      await expect(cowOrder(USDC, USDG, "buy")).toBeAllowed()
    })

    it("forbids any other pair and a third-party receiver", async () => {
      await expect(cowOrder(USDC, wstETH)).toBeForbidden()
      await expect(cowOrder(wstETH, USDC)).toBeForbidden()
      await expect(cowOrder(USDC, USDT)).toBeForbidden()
      await expect(cowOrder(USDG, USDC, "sell", stranger)).toBeForbidden()
    })
  })

  describe("K - Morpho Blue (venue_kind: morpho_market): two wstETH/USDC and one weETH/USDC 86% market", () => {
    const morphoBlue = contracts.mainnet.morpho.morphoBlue
    const blue = () => kit.asMember.morpho.morphoBlue
    const lltv = "860000000000000000"
    // 0xb323495f7e4148be5643a4ea4a8221eef163e4bccfdedc2a6f4696baacbc86cc
    const wstethUsdcA = {
      loanToken: USDC,
      collateralToken: wstETH,
      oracle: morpho.oracleWstEthUsdc,
      irm: morpho.adaptativeCurveIrm,
      lltv,
    }
    // 0x7e585a933ffe8443c371b4f8cfeb4430f5f6a14c2f32a898c26662c67a1cb8b8
    const wstethUsdcB = { ...wstethUsdcA, oracle: morpho.oracleWstEthUsdcV2 }
    // 0x85252bb8485c99bba46fe149c7dd2aad83672640f53c630890673cf1848ba16e
    const weethUsdc = {
      ...wstethUsdcA,
      collateralToken: weETH,
      oracle: morpho.oracleWeEthUsdc,
    }
    const markets = [wstethUsdcA, wstethUsdcB, weethUsdc]

    it("approves wstETH, weETH and USDC to Morpho Blue, and to no one else", async () => {
      for (const token of [wstETH, weETH, USDC]) {
        await expect(
          erc20().attach(token).approve(morphoBlue, 1n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(morphoBlue, 0n)
        ).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, 1n)
        ).toBeForbidden()
      }
      await expect(erc20().attach(WETH).approve(morphoBlue, 1n)).toBeForbidden()
    })

    it("supplies / withdraws collateral and borrows / repays on each market for the avatar", async () => {
      for (const m of markets) {
        await expect(
          blue().supplyCollateral(m, 1n, avatar.address, "0x")
        ).toBeAllowed()
        await expect(
          blue().borrow(m, 1n, 0n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(
          blue().repay(m, 1n, 0n, avatar.address, "0x")
        ).toBeAllowed()
        await expect(
          blue().repay(m, 0n, 1n, avatar.address, "0x")
        ).toBeAllowed()
        await expect(
          blue().withdrawCollateral(m, 1n, avatar.address, avatar.address)
        ).toBeAllowed()
      }
    })

    it("forbids a third-party onBehalf or receiver, and callback data", async () => {
      for (const m of markets) {
        await expect(
          blue().borrow(m, 1n, 0n, stranger, avatar.address)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          blue().borrow(m, 1n, 0n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          blue().withdrawCollateral(m, 1n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          blue().withdrawCollateral(m, 1n, stranger, avatar.address)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          blue().supplyCollateral(m, 1n, stranger, "0x")
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(blue().repay(m, 1n, 0n, stranger, "0x")).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(
          blue().supplyCollateral(m, 1n, avatar.address, "0x01")
        ).toBeForbidden()
        await expect(
          blue().repay(m, 1n, 0n, avatar.address, "0x01")
        ).toBeForbidden()
      }
    })

    it("forbids any other market: a wrong oracle, LLTV, loan or collateral token", async () => {
      const others = [
        { ...wstethUsdcA, lltv: "915000000000000000" },
        { ...wstethUsdcA, oracle: morpho.oracleWeEthUsdc },
        { ...weethUsdc, oracle: morpho.oracleWstEthUsdc },
        { ...wstethUsdcA, loanToken: USDT },
        { ...wstethUsdcA, collateralToken: WETH },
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

    it("forbids supply, withdraw and authorization", async () => {
      await expect(
        blue().supply(wstethUsdcA, 1n, 0n, avatar.address, "0x")
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        blue().withdraw(wstethUsdcA, 1n, 0n, avatar.address, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(blue().setAuthorization(stranger, true)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("L - Sky LitePSM DAI <-> USDC and UsdsPsmWrapper USDS <-> USDC", () => {
    const litePsm = contracts.mainnet.spark.litePsmUsdcA
    const wrapper = contracts.mainnet.spark.UsdsPsmWrapper
    const lite = () => kit.asMember.spark.litePsmUsdcA
    const usdsPsm = () => kit.asMember.spark.UsdsPsmWrapper

    it("approves DAI / USDC to the LitePSM and USDS / USDC to the wrapper only", async () => {
      for (const token of [DAI, USDC]) {
        await expect(erc20().attach(token).approve(litePsm, 1n)).toBeAllowed()
      }
      for (const token of [USDS, USDC]) {
        await expect(erc20().attach(token).approve(wrapper, 1n)).toBeAllowed()
      }
      await expect(erc20().attach(USDS).approve(litePsm, 1n)).toBeForbidden()
      await expect(erc20().attach(DAI).approve(wrapper, 1n)).toBeForbidden()
      await expect(erc20().attach(DAI).approve(stranger, 1n)).toBeForbidden()
    })

    it("sells and buys USDC for the avatar on both", async () => {
      for (const psm of [lite, usdsPsm]) {
        await expect(psm().sellGem(avatar.address, 1n)).toBeAllowed()
        await expect(psm().buyGem(avatar.address, 1n)).toBeAllowed()
      }
    })

    it("forbids a third-party receiver", async () => {
      for (const psm of [lite, usdsPsm]) {
        await expect(psm().sellGem(stranger, 1n)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(psm().buyGem(stranger, 1n)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("forbids the no-fee variants", async () => {
      await expect(lite().sellGemNoFee(avatar.address, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(lite().buyGemNoFee(avatar.address, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("M - Spark (venue_kind: spark): wstETH / weETH collateral, DAI / USDC / USDS / WETH debt", () => {
    const spark = () => kit.asMember.spark.poolV3
    const sparkPool = contracts.mainnet.spark.poolV3

    it("approves the LSTs, the three stablecoins and WETH to the Pool, and to no one else", async () => {
      for (const token of [wstETH, weETH, DAI, USDC, USDS, WETH]) {
        await expect(erc20().attach(token).approve(sparkPool, 1n)).toBeAllowed()
        await expect(erc20().attach(token).approve(sparkPool, 0n)).toBeAllowed()
        await expect(
          erc20().attach(token).approve(stranger, 1n)
        ).toBeForbidden()
      }
      await expect(erc20().attach(USDT).approve(sparkPool, 1n)).toBeForbidden()
    })

    it("supplies, enables as collateral and withdraws wstETH / weETH for the avatar", async () => {
      for (const token of [wstETH, weETH]) {
        await expect(spark().supply(token, 1n, avatar.address, 0)).toBeAllowed()
        await expect(
          spark().setUserUseReserveAsCollateral(token, true)
        ).toBeAllowed()
        await expect(spark().withdraw(token, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("forbids disabling collateral, other assets and a third party", async () => {
      for (const token of [wstETH, weETH]) {
        await expect(
          spark().setUserUseReserveAsCollateral(token, false)
        ).toBeForbidden()
        await expect(spark().supply(token, 1n, stranger, 0)).toBeForbidden()
        await expect(spark().withdraw(token, 1n, stranger)).toBeForbidden()
      }
      await expect(
        spark().setUserUseReserveAsCollateral(USDC, true)
      ).toBeForbidden()
      await expect(spark().supply(WETH, 1n, avatar.address, 0)).toBeForbidden()
      await expect(spark().supply(USDC, 1n, avatar.address, 0)).toBeForbidden()
    })

    it("borrows and repays DAI, USDC, USDS and WETH for the avatar", async () => {
      for (const asset of [DAI, USDC, USDS, WETH]) {
        await expect(
          spark().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeAllowed()
        await expect(spark().repay(asset, 1n, 2, avatar.address)).toBeAllowed()
      }
    })

    it("forbids USDT and LST debt, a third party and E-mode other than 0 / 1", async () => {
      for (const asset of [USDT, wstETH]) {
        await expect(
          spark().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
      for (const asset of [DAI, USDC, USDS, WETH]) {
        await expect(spark().borrow(asset, 1n, 2, 0, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(spark().repay(asset, 1n, 2, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
      await expect(spark().setUserEMode(0)).toBeAllowed()
      await expect(spark().setUserEMode(1)).toBeAllowed()
      await expect(spark().setUserEMode(2)).toBeForbidden(Status.OrViolation)
    })
  })

  describe("N - Compound v3 WETH Market (cWETHv3): wstETH / weETH collateral, WETH debt", () => {
    const cWethV3 = contracts.mainnet.compoundV3.cWethV3
    const cw = () => comet(cWethV3)

    it("approves wstETH, weETH and WETH to the Comet, not USDC or a stranger", async () => {
      for (const token of [wstETH, weETH, WETH]) {
        await expect(erc20().attach(token).approve(cWethV3, 1n)).toBeAllowed()
        await expect(erc20().attach(token).approve(cWethV3, 0n)).toBeAllowed()
      }
      await expect(erc20().attach(USDC).approve(cWethV3, 1n)).toBeForbidden()
      await expect(erc20().attach(WETH).approve(stranger, 1n)).toBeForbidden()
    })

    it("supplies and withdraws wstETH / weETH (collateral) and WETH (repay / borrow)", async () => {
      for (const token of [wstETH, weETH, WETH]) {
        await expect(cw().supply(token, 1n)).toBeAllowed()
        await expect(cw().withdraw(token, 1n)).toBeAllowed()
      }
    })

    it("forbids other assets, the To / From variants, delegation and transfers", async () => {
      await expect(cw().supply(USDC, 1n)).toBeForbidden(Status.OrViolation)
      await expect(cw().withdraw(USDT, 1n)).toBeForbidden(Status.OrViolation)
      await expect(cw().supplyTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        cw().supplyFrom(avatar.address, stranger, wstETH, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(cw().withdrawTo(stranger, WETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        cw().withdrawFrom(avatar.address, stranger, WETH, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(cw().allow(stranger, true)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(cw().transferAsset(stranger, weETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })
})
