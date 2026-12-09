import {
  AbiCoder,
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
  compoundV3,
  cowSwap,
  crvUSD,
  DAI,
  eETH,
  MORPHO,
  morpho,
  rETH,
  stETH,
  USDC,
  USDG,
  USDT,
  WETH,
  weETH,
  wstETH,
  YB,
} from "@/addresses/eth"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
  uniswapV4WstethWeethPoolKey as key,
} from "../../addresses"
import { parameters } from "../../instances/main_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

// `c.avatar` resolves to the avatar of the Roles mod the test deploys (`avatar.address`).
// Entries that hard-code `parameters.avatar` (Merkl) are tested with `parameters.avatar`.

const erc20 = () => kit.asMember.weth
const mainSpokeAddress = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpokeAddress = contracts.mainnet.aaveV4.bluechipSpoke
const mainSpoke = () => kit.asMember.aaveV4.mainSpoke
const bluechipSpoke = () => kit.asMember.aaveV4.bluechipSpoke
const comet = () => kit.asMember.compoundV3.comet.attach(compoundV3.cUSDCv3)
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)

const cowOrder = (
  sellToken: string,
  buyToken: string,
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
      kind: id("sell"),
      partiallyFillable: false,
      sellTokenBalance: id("erc20"),
      buyTokenBalance: id("erc20"),
      appData: keccak256(toUtf8Bytes("TEST")),
    },
    30 * 60,
    0
  )

const abi = AbiCoder.defaultAbiCoder()

// Uniswap v4 unlockData = abi.encode(bytes actions, bytes[] params)
const unlock = (actions: string, params: string[]) =>
  abi.encode(["bytes", "bytes[]"], [actions, params])
const mintParams = (
  poolKey: readonly [string, string, number, number, string],
  owner: string
) =>
  abi.encode(
    [
      "(address,address,uint24,int24,address)",
      "int24",
      "int24",
      "uint256",
      "uint128",
      "uint128",
      "address",
      "bytes",
    ],
    [poolKey, -10, 10, 1000n, 10n ** 18n, 10n ** 18n, owner, "0x"]
  )
const poolKey = [
  key.currency0,
  key.currency1,
  key.fee,
  key.tickSpacing,
  key.hooks,
] as const
const modifyParams = abi.encode(
  ["uint256", "uint256", "uint128", "uint128", "bytes"],
  [1n, 1000n, 0n, 0n, "0x"]
)
const burnParams = abi.encode(
  ["uint256", "uint128", "uint128", "bytes"],
  [1n, 0n, 0n, "0x"]
)
const pair = (c0: string, c1: string) =>
  abi.encode(["address", "address"], [c0, c1])
const pairTo = (c0: string, c1: string, to: string) =>
  abi.encode(["address", "address", "address"], [c0, c1, to])
const deadline = 2n ** 48n

describe("eth-alpha-fund-v2 mainnet MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Shares contract allowance (redemptions pull from the avatar)", () => {
    it("approves WETH and wstETH to the shares contract", async () => {
      await expect(
        erc20().attach(WETH).approve(parameters.shares, parseUnits("1", 18))
      ).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(parameters.shares, parseUnits("1", 18))
      ).toBeAllowed()
    })

    it("does not approve other assets to the shares contract", async () => {
      await expect(
        erc20().attach(weETH).approve(parameters.shares, parseUnits("1", 18))
      ).toBeForbidden()
      await expect(
        erc20().attach(USDC).approve(parameters.shares, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("does not approve wstETH to a stranger", async () => {
      await expect(
        erc20().attach(wstETH).approve(stranger, parseUnits("1", 18))
      ).toBeForbidden()
    })
  })

  describe("WETH wrap / unwrap", () => {
    it("wraps and unwraps", async () => {
      await expect(
        kit.asMember.weth.deposit({ value: parseUnits("1", 18) })
      ).toBeAllowed()
      await expect(kit.asMember.weth.withdraw(1n)).toBeAllowed()
    })

    it("does not transfer WETH", async () => {
      await expect(kit.asMember.weth.transfer(stranger, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Aave v3 Core and Spark: supply WETH / LSTs, no borrowing", () => {
    for (const [name, pool] of [
      ["Aave v3 Core", () => kit.asMember.aaveV3.poolCoreV3],
      ["Spark", () => kit.asMember.spark.poolV3],
    ] as const) {
      it(`${name}: supplies and withdraws WETH for the avatar`, async () => {
        await expect(pool().supply(WETH, 1n, avatar.address, 0)).toBeAllowed()
        await expect(pool().withdraw(WETH, 1n, avatar.address)).toBeAllowed()
      })
      it(`${name}: does not borrow WETH`, async () => {
        await expect(
          pool().borrow(WETH, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      })
      it(`${name}: does not supply on behalf of a stranger`, async () => {
        await expect(pool().supply(WETH, 1n, stranger, 0)).toBeForbidden()
      })
    }
  })

  describe("ether.fi", () => {
    const etherfi = () => kit.asMember.etherfi

    it("stakes ETH for eETH through deposit(), not deposit(address)", async () => {
      await expect(
        etherfi().liquidityPool["deposit()"]({ value: 1n })
      ).toBeAllowed()
      await expect(
        etherfi().liquidityPool["deposit(address)"](stranger, { value: 1n })
      ).toBeForbidden(Status.FunctionNotAllowed)
    })

    it("approves eETH to the LiquidityPool and weETH, not to a stranger", async () => {
      await expect(
        erc20()
          .attach(eETH)
          .approve(contracts.mainnet.etherfi.liquidityPool, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(eETH).approve(contracts.mainnet.etherfi.weEth, 1n)
      ).toBeAllowed()
      await expect(erc20().attach(eETH).approve(stranger, 1n)).toBeForbidden()
    })

    it("requests and claims withdrawals through the assistant (delegatecall)", async () => {
      await expect(
        etherfi().assistant.requestWithdraw.delegateCall(1n)
      ).toBeAllowed()
      await expect(
        etherfi().assistant.claimWithdraw.delegateCall(1n)
      ).toBeAllowed()
    })

    it("does not delegatecall into other ether.fi contracts", async () => {
      await expect(etherfi().weEth.wrap.delegateCall(1n)).toBeForbidden(
        Status.DelegateCallNotAllowed
      )
      await expect(
        etherfi().liquidityPool["deposit()"].delegateCall({ value: 1n })
      ).toBeForbidden(Status.DelegateCallNotAllowed)
    })

    it("stakes ETH for weETH through the deposit adapter, ETH only", async () => {
      await expect(
        etherfi().depositAdapter.depositETHForWeETH(ZeroAddress, { value: 1n })
      ).toBeAllowed()
      await expect(
        etherfi().depositAdapter.depositWETHForWeETH(1n, ZeroAddress)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })

    it("wraps and unwraps weETH, no transfers", async () => {
      await expect(etherfi().weEth.wrap(1n)).toBeAllowed()
      await expect(etherfi().weEth.unwrap(1n)).toBeAllowed()
      await expect(etherfi().weEth.transfer(stranger, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("claims KING rewards for the avatar only", async () => {
      await expect(
        etherfi().kingDistributor.claim(avatar.address, 1n, ZeroHash, [])
      ).toBeAllowed()
      await expect(
        etherfi().kingDistributor.claim(stranger, 1n, ZeroHash, [])
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("recovers the avatar's own withdrawal-queue adapter entries, nothing broader", async () => {
      const adapter = () => etherfi().assistedBalanceAdapter
      await expect(adapter().evict("0x")).toBeAllowed()
      await expect(adapter().remove(1n)).toBeAllowed()
      await expect(adapter().submit(1n)).toBeAllowed()
      await expect(adapter().clearAccount()).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(adapter().submitFor(stranger, "0x")).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Aave v4 approvals", () => {
    it("approves wstETH / weETH / USDC / USDG to the Main Spoke", async () => {
      for (const token of [wstETH, weETH, USDC, USDG]) {
        await expect(
          erc20().attach(token).approve(mainSpokeAddress, 1n)
        ).toBeAllowed()
      }
    })

    it("approves wstETH / USDC / USDG to the Bluechip Spoke", async () => {
      for (const token of [wstETH, USDC, USDG]) {
        await expect(
          erc20().attach(token).approve(bluechipSpokeAddress, 1n)
        ).toBeAllowed()
      }
    })

    it("does not approve WETH to the Spokes or weETH to the Bluechip Spoke", async () => {
      await expect(
        erc20().attach(WETH).approve(mainSpokeAddress, 1n)
      ).toBeForbidden()
      await expect(
        erc20().attach(weETH).approve(bluechipSpokeAddress, 1n)
      ).toBeForbidden()
    })
  })

  describe("Origin ARM (WETH): deposit, request and claim redeem", () => {
    const arm = () => kit.asMember.origin.armWeth

    it("approves WETH to the ARM only", async () => {
      await expect(
        erc20().attach(WETH).approve(contracts.mainnet.origin.armWeth, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(contracts.mainnet.origin.armWeth, 1n)
      ).toBeForbidden()
    })

    it("deposits for the caller and redeems", async () => {
      await expect(arm()["deposit(uint256)"](1n)).toBeAllowed()
      await expect(arm().requestRedeem(1n)).toBeAllowed()
      await expect(arm().claimRedeem(0n)).toBeAllowed()
    })

    it("does not deposit to a receiver or swap", async () => {
      await expect(
        arm()["deposit(uint256,address)"](1n, stranger)
      ).toBeForbidden()
      await expect(
        arm()[
          "swapExactTokensForTokens(address,address,uint256,uint256,address)"
        ](WETH, wstETH, 1n, 0n, avatar.address)
      ).toBeForbidden()
    })
  })

  describe("Aave v4 Main Spoke: wstETH / weETH collateral, USDC / USDG debt", () => {
    it("supplies, withdraws and toggles wstETH / weETH collateral for the avatar", async () => {
      for (const r of [main.wstethCore, main.weethCore]) {
        await expect(mainSpoke().supply(r, 1n, avatar.address)).toBeAllowed()
        await expect(mainSpoke().withdraw(r, 1n, avatar.address)).toBeAllowed()
        await expect(
          mainSpoke().setUsingAsCollateral(r, true, avatar.address)
        ).toBeAllowed()
        await expect(
          mainSpoke().setUsingAsCollateral(r, false, avatar.address)
        ).toBeAllowed()
      }
    })

    it("does not supply, withdraw or toggle for a stranger", async () => {
      await expect(
        mainSpoke().supply(main.wstethCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        mainSpoke().withdraw(main.wstethCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        mainSpoke().setUsingAsCollateral(main.weethCore, true, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("does not supply WETH (0) or a stablecoin reserve", async () => {
      await expect(
        mainSpoke().supply(main.wethCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        mainSpoke().supply(main.usdcCore, 1n, avatar.address)
      ).toBeForbidden()
    })

    it("borrows and repays USDC / USDG for the avatar", async () => {
      for (const r of [main.usdcCore, main.usdgCore]) {
        await expect(mainSpoke().borrow(r, 1n, avatar.address)).toBeAllowed()
        await expect(mainSpoke().repay(r, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("does not borrow WETH or for a stranger", async () => {
      await expect(
        mainSpoke().borrow(main.wethCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        mainSpoke().borrow(main.usdcCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        mainSpoke().repay(main.usdcCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("refreshes the avatar's own dynamic config / risk premium only", async () => {
      await expect(
        mainSpoke().updateUserDynamicConfig(avatar.address)
      ).toBeAllowed()
      await expect(
        mainSpoke().updateUserRiskPremium(avatar.address)
      ).toBeAllowed()
      await expect(mainSpoke().updateUserDynamicConfig(stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(mainSpoke().updateUserRiskPremium(stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })
  })

  describe("Aave v4 Bluechip Spoke: wstETH Prime collateral, USDC / USDG debt", () => {
    it("supplies, withdraws and toggles wstETH Prime (3) for the avatar", async () => {
      const r = bluechip.wstethPrime
      await expect(bluechipSpoke().supply(r, 1n, avatar.address)).toBeAllowed()
      await expect(
        bluechipSpoke().withdraw(r, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().setUsingAsCollateral(r, true, avatar.address)
      ).toBeAllowed()
    })

    it("does not supply for a stranger or supply a stablecoin reserve", async () => {
      await expect(
        bluechipSpoke().supply(bluechip.wstethPrime, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        bluechipSpoke().withdraw(bluechip.wstethPrime, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        bluechipSpoke().supply(bluechip.usdcPrime, 1n, avatar.address)
      ).toBeForbidden()
    })

    it("borrows and repays USDC Prime / USDC Core / USDG Core for the avatar", async () => {
      for (const r of [
        bluechip.usdcPrime,
        bluechip.usdcCore,
        bluechip.usdgCore,
      ]) {
        await expect(
          bluechipSpoke().borrow(r, 1n, avatar.address)
        ).toBeAllowed()
        await expect(bluechipSpoke().repay(r, 1n, avatar.address)).toBeAllowed()
      }
    })

    it("does not borrow wstETH or for a stranger", async () => {
      await expect(
        bluechipSpoke().borrow(bluechip.wstethPrime, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        bluechipSpoke().borrow(bluechip.usdcPrime, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        bluechipSpoke().repay(bluechip.usdgCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("refreshes the avatar's own dynamic config / risk premium only", async () => {
      await expect(
        bluechipSpoke().updateUserDynamicConfig(avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().updateUserRiskPremium(avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().updateUserDynamicConfig(stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        bluechipSpoke().updateUserRiskPremium(stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })
  })

  describe("Compound v3 cUSDCv3: wstETH / weETH collateral, USDC debt", () => {
    it("approves wstETH / weETH / USDC to cUSDCv3, not WETH", async () => {
      for (const token of [wstETH, weETH, USDC]) {
        await expect(
          erc20().attach(token).approve(compoundV3.cUSDCv3, 1n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(WETH).approve(compoundV3.cUSDCv3, 1n)
      ).toBeForbidden()
    })

    it("supplies and withdraws wstETH / weETH / USDC", async () => {
      for (const token of [wstETH, weETH, USDC]) {
        await expect(comet().supply(token, 1n)).toBeAllowed()
        await expect(comet().withdraw(token, 1n)).toBeAllowed()
      }
    })

    it("does not supply other assets or use the To variants", async () => {
      await expect(comet().supply(WETH, 1n)).toBeForbidden(Status.OrViolation)
      await expect(comet().withdraw(USDT, 1n)).toBeForbidden(Status.OrViolation)
      await expect(comet().supplyTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(comet().withdrawTo(stranger, USDC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Morpho vault kpk USDC Yield RWA (hand-scoped)", () => {
    const rwa = () => vault(morpho.kpkUsdcYieldRWA)

    it("approves USDC to the RWA vault, not to a stranger", async () => {
      await expect(
        erc20().attach(USDC).approve(morpho.kpkUsdcYieldRWA, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(WETH).approve(morpho.kpkUsdcYieldRWA, 1n)
      ).toBeForbidden()
    })

    it("deposits, withdraws and redeems for the avatar", async () => {
      await expect(rwa().deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        rwa().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        rwa().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("does not deposit for or withdraw to a stranger, nor mint", async () => {
      await expect(rwa().deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(rwa().withdraw(1n, stranger, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(rwa().redeem(1n, stranger, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(rwa().mint(1n, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Morpho vaults: forceDeallocate on behalf of the avatar", () => {
    for (const address of [
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ]) {
      it(`force deallocates ${address} for the avatar only`, async () => {
        await expect(
          vault(address).forceDeallocate(stranger, "0x", 1n, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(address).forceDeallocate(stranger, "0x", 1n, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
      })
    }

    it("does not force deallocate on another vault", async () => {
      await expect(
        vault(stranger).forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("Morpho vaults (defi-kit): kpk ETH Yield v2 and kpk USDC Yield v2", () => {
    it("approves and deposits into both vaults for the avatar", async () => {
      await expect(
        erc20().attach(WETH).approve(morpho.kpkEthYieldV2, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(morpho.kpkUsdcYieldV2, 1n)
      ).toBeAllowed()
      for (const address of [morpho.kpkEthYieldV2, morpho.kpkUsdcYieldV2]) {
        await expect(vault(address).deposit(1n, avatar.address)).toBeAllowed()
        await expect(
          vault(address).redeem(1n, avatar.address, avatar.address)
        ).toBeAllowed()
      }
    })

    it("does not deposit for a stranger", async () => {
      await expect(
        vault(morpho.kpkEthYieldV2).deposit(1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })
  })

  describe("Lido (defi-kit)", () => {
    it("stakes, wraps and requests withdrawals for the avatar", async () => {
      await expect(
        kit.asMember.lido.stEth.submit(ZeroAddress, { value: 1n })
      ).toBeAllowed()
      await expect(kit.asMember.lido.wstEth.wrap(1n)).toBeAllowed()
      await expect(kit.asMember.lido.wstEth.unwrap(1n)).toBeAllowed()
      await expect(
        kit.asMember.lido.unstEth.requestWithdrawals([1n], avatar.address)
      ).toBeAllowed()
    })

    it("does not request withdrawals for a stranger", async () => {
      await expect(
        kit.asMember.lido.unstEth.requestWithdrawals([1n], stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })
  })

  describe("CowSwap (defi-kit)", () => {
    it("approves the sell tokens to the vault relayer, not others", async () => {
      await expect(
        erc20().attach(MORPHO).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(DAI).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeForbidden()
    })

    it("rotates WETH <-> LSTs, USDC <-> USDG and sells MORPHO", async () => {
      await expect(cowOrder(WETH, wstETH)).toBeAllowed()
      await expect(cowOrder(weETH, stETH)).toBeAllowed()
      await expect(cowOrder(USDC, USDG)).toBeAllowed()
      await expect(cowOrder(MORPHO, WETH)).toBeAllowed()
    })

    it("does not buy MORPHO, trade other tokens or pay a stranger", async () => {
      await expect(cowOrder(USDC, MORPHO)).toBeForbidden()
      await expect(cowOrder(WETH, DAI)).toBeForbidden()
      await expect(cowOrder(DAI, WETH)).toBeForbidden()
      await expect(cowOrder(WETH, wstETH, stranger)).toBeForbidden()
    })
  })

  describe("Merkl", () => {
    const claim = (users: string[]) =>
      kit.asMember.merkl.angleDistributor.claim(
        users,
        users.map(() => MORPHO),
        users.map(() => 1n),
        users.map(() => [])
      )

    it("claims 1 to 5 rewards for the Portfolio Safe", async () => {
      for (let n = 1; n <= 5; n++) {
        await expect(claim(Array(n).fill(parameters.avatar))).toBeAllowed()
      }
    })

    it("does not claim for a stranger or with more than 5 entries", async () => {
      await expect(claim([stranger])).toBeForbidden()
      await expect(claim([parameters.avatar, stranger])).toBeForbidden()
      await expect(claim(Array(6).fill(parameters.avatar))).toBeForbidden()
    })
  })

  describe("Uniswap v4 wstETH/weETH 0.01%", () => {
    const posm = () => kit.asMember.uniswapV4.positionManager
    const positionManager = contracts.mainnet.uniswapV4.positionManager
    const iface = () => kit.asMember.uniswapV4.positionManager.interface
    const mintCall = (
      poolKeyArg:
        | typeof poolKey
        | readonly [string, string, number, number, string],
      owner: string,
      settle = pair(wstETH, weETH)
    ) =>
      iface().encodeFunctionData("modifyLiquidities", [
        unlock("0x020d", [mintParams(poolKeyArg, owner), settle]),
        deadline,
      ])
    // TAKE_PAIR is pinned to the Portfolio Safe as exact bytes (parameters.avatar)
    const takeToSafe = pairTo(wstETH, weETH, parameters.avatar)

    it("approves wstETH / weETH to Permit2 and Permit2 to the PositionManager", async () => {
      await expect(
        erc20().attach(wstETH).approve(contracts.mainnet.uniswap.permit2, 1n)
      ).toBeAllowed()
      await expect(
        kit.asMember.uniswap.permit2.approve(weETH, positionManager, 1n, 0)
      ).toBeAllowed()
      await expect(
        kit.asMember.uniswap.permit2.approve(weETH, stranger, 1n, 0)
      ).toBeForbidden()
      await expect(
        kit.asMember.uniswap.permit2.approve(WETH, positionManager, 1n, 0)
      ).toBeForbidden()
    })

    it("mints through multicall, NFT to the avatar", async () => {
      await expect(
        posm().multicall([mintCall(poolKey, avatar.address)])
      ).toBeAllowed()
    })

    it("does not mint to a stranger, in another pool, or more than one call", async () => {
      await expect(
        posm().multicall([mintCall(poolKey, stranger)])
      ).toBeForbidden()
      await expect(
        posm().multicall([
          mintCall(
            [key.currency0, key.currency1, 500, 10, key.hooks],
            avatar.address
          ),
        ])
      ).toBeForbidden()
      await expect(
        posm().multicall([
          mintCall(poolKey, avatar.address),
          mintCall(poolKey, avatar.address),
        ])
      ).toBeForbidden()
      await expect(
        posm().multicall([mintCall(poolKey, avatar.address, pair(rETH, weETH))])
      ).toBeForbidden()
      // mint directly on modifyLiquidities is not in the pattern
      await expect(
        posm().modifyLiquidities(
          unlock("0x020d", [
            mintParams(poolKey, avatar.address),
            pair(wstETH, weETH),
          ]),
          deadline
        )
      ).toBeForbidden()
    })

    it("increases, decreases and burns, tokens to the Safe", async () => {
      await expect(
        posm().modifyLiquidities(
          unlock("0x000d", [modifyParams, pair(wstETH, weETH)]),
          deadline
        )
      ).toBeAllowed()
      await expect(
        posm().modifyLiquidities(
          unlock("0x0111", [modifyParams, takeToSafe]),
          deadline
        )
      ).toBeAllowed()
      await expect(
        posm().modifyLiquidities(
          unlock("0x0311", [burnParams, takeToSafe]),
          deadline
        )
      ).toBeAllowed()
    })

    it("does not take to a stranger, add actions or settle other tokens", async () => {
      await expect(
        posm().modifyLiquidities(
          unlock("0x0111", [modifyParams, pairTo(wstETH, weETH, stranger)]),
          deadline
        )
      ).toBeForbidden()
      // DECREASE + TAKE_PAIR + SWEEP: an extra action is not in any pattern
      await expect(
        posm().modifyLiquidities(
          unlock("0x011114", [
            modifyParams,
            takeToSafe,
            abi.encode(["address", "address"], [wstETH, stranger]),
          ]),
          deadline
        )
      ).toBeForbidden()
      await expect(
        posm().modifyLiquidities(
          unlock("0x000d", [modifyParams, pair(rETH, weETH)]),
          deadline
        )
      ).toBeForbidden()
    })
  })

  describe("YieldBasis yb-WETH: deposit / withdraw to the avatar", () => {
    const lt = () => kit.asMember.yieldBasis.ybWeth
    const ybWeth = contracts.mainnet.yieldBasis.ybWeth

    it("approves WETH and crvUSD to the LT", async () => {
      await expect(erc20().attach(WETH).approve(ybWeth, 1n)).toBeAllowed()
      await expect(erc20().attach(crvUSD).approve(ybWeth, 1n)).toBeAllowed()
      await expect(erc20().attach(WETH).approve(stranger, 1n)).toBeForbidden()
    })

    it("deposits, withdraws and emergency-withdraws to the avatar", async () => {
      await expect(
        lt()["deposit(uint256,uint256,uint256,address)"](
          1n,
          1n,
          0n,
          avatar.address
        )
      ).toBeAllowed()
      await expect(
        lt()["withdraw(uint256,uint256,address)"](1n, 0n, avatar.address)
      ).toBeAllowed()
      await expect(
        lt()["emergency_withdraw(uint256,address)"](1n, avatar.address)
      ).toBeAllowed()
    })

    it("does not send to a stranger or touch admin / transfer functions", async () => {
      await expect(
        lt()["deposit(uint256,uint256,uint256,address)"](1n, 1n, 0n, stranger)
      ).toBeForbidden()
      await expect(
        lt()["withdraw(uint256,uint256,address)"](1n, 0n, stranger)
      ).toBeForbidden()
      await expect(
        lt()["emergency_withdraw(uint256,address,address)"](
          1n,
          avatar.address,
          avatar.address
        )
      ).toBeForbidden()
      await expect(lt().transfer(stranger, 1n)).toBeForbidden()
      await expect(lt().approve(stranger, 1n)).toBeForbidden()
    })
  })

  describe("YieldBasis yb-WETH gauge: stake, unstake and claim YB to the avatar", () => {
    const gauge = () => kit.asMember.yieldBasis.ybWethGauge
    const ybWethGauge = contracts.mainnet.yieldBasis.ybWethGauge

    it("approves yb-WETH to the gauge only", async () => {
      await expect(
        erc20()
          .attach(contracts.mainnet.yieldBasis.ybWeth)
          .approve(ybWethGauge, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(WETH).approve(ybWethGauge, 1n)
      ).toBeForbidden()
    })

    it("stakes, unstakes and claims YB to the avatar", async () => {
      await expect(gauge().deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        gauge().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        gauge().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        gauge()["claim(address,address)"](YB, avatar.address)
      ).toBeAllowed()
    })

    it("does not stake, unstake or claim for a stranger", async () => {
      await expect(gauge().deposit(1n, stranger)).toBeForbidden()
      await expect(
        gauge().withdraw(1n, stranger, avatar.address)
      ).toBeForbidden()
      await expect(
        gauge().withdraw(1n, avatar.address, stranger)
      ).toBeForbidden()
      await expect(gauge().redeem(1n, stranger, avatar.address)).toBeForbidden()
      await expect(gauge().redeem(1n, avatar.address, stranger)).toBeForbidden()
      await expect(
        gauge()["claim(address,address)"](YB, stranger)
      ).toBeForbidden()
    })

    it("does not claim another reward token, mint, transfer or touch admin functions", async () => {
      await expect(
        gauge()["claim(address,address)"](WETH, avatar.address)
      ).toBeForbidden()
      await expect(gauge().mint(1n, avatar.address)).toBeForbidden()
      await expect(gauge().transfer(stranger, 1n)).toBeForbidden()
      await expect(gauge().approve(stranger, 1n)).toBeForbidden()
      await expect(gauge().add_reward(WETH, stranger)).toBeForbidden()
    })

    it("does not stake into another gauge", async () => {
      await expect(
        gauge().attach(stranger).deposit(1n, avatar.address)
      ).toBeForbidden()
    })

    it("sells YB for WETH on CowSwap, never buys it", async () => {
      await expect(
        erc20().attach(YB).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeAllowed()
      await expect(cowOrder(YB, WETH)).toBeAllowed()
      await expect(cowOrder(WETH, YB)).toBeForbidden()
    })
  })
})
