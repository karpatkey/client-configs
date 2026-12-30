import { id, keccak256, parseUnits, toUtf8Bytes, ZeroAddress } from "ethers"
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
  kyberswap,
  morpho,
  stETH,
  USDC,
  USDG,
  USDS,
  USDT,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
  etherfiWithdrawalAssistant,
} from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const spoke = () => kit.asMember.aaveV4.mainSpoke
const bluechipSpoke = () => kit.asMember.aaveV4.bluechipSpoke
const erc20 = () => kit.asMember.weth
const comet = () =>
  kit.asMember.compoundV3.comet.attach(contracts.mainnet.compoundV3.cUsdcV3)
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
const bluechipSpokeAddress = contracts.mainnet.aaveV4.bluechipSpoke
const cWethV3 = contracts.mainnet.compoundV3.cWethV3
const wethComet = () => kit.asMember.compoundV3.comet.attach(cWethV3)
const leverage = contracts.mainnet.oiv.leverage
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const poolPrimeV3 = contracts.mainnet.aaveV3.poolPrimeV3

// KyberSwap MetaAggregationRouterV2.swap calldata, by default the pinned LST -> WETH route
const kyberSwap = ({
  srcToken = wstETH as string,
  dstToken = WETH as string,
  callTarget = kyberswap.executor as string,
  srcReceiver = kyberswap.executor as string,
  dstReceiver = leverage as string,
} = {}) =>
  kit.asMember.kyberswap.metaAggregationRouterV2.interface.encodeFunctionData(
    "swap",
    [
      {
        callTarget,
        approveTarget: ZeroAddress,
        targetData: "0x",
        desc: {
          srcToken,
          dstToken,
          srcReceivers: [srcReceiver],
          srcAmounts: [1n],
          feeReceivers: [],
          feeAmounts: [],
          dstReceiver,
          amount: 1n,
          minReturnAmount: 1n,
          flags: 0n,
          permit: "0x",
        },
        clientData: "0x",
      },
    ]
  )

const deleverage = ({
  pool = poolCoreV3 as string,
  collateral = wstETH as string,
  maxSwapPriceImpact = 20000000000000000n,
  swapTarget = kyberswap.metaAggregationRouterV2 as string,
  swapCalldata = kyberSwap(),
} = {}) =>
  kit.asMember.oiv.leverage.deleverageAavePosition.delegateCall(
    pool,
    collateral,
    0n,
    maxSwapPriceImpact,
    swapTarget,
    swapCalldata
  )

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

describe("eth-alpha-fund-v2 mainnet EXIT", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v4: repay stablecoin debt, withdraw LST collateral", () => {
    it("approves USDC to the Main Spoke, not to a stranger", async () => {
      await expect(
        erc20().attach(USDC).approve(mainSpoke, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("repays USDC for the avatar only", async () => {
      await expect(
        spoke().repay(main.usdcCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(spoke().repay(main.usdcCore, 1n, stranger)).toBeForbidden()
      await expect(
        bluechipSpoke().repay(bluechip.usdcPrime, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("withdraws wstETH / weETH collateral to the avatar only", async () => {
      await expect(
        spoke().withdraw(main.wstethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(main.weethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(main.wstethCore, 1n, stranger)
      ).toBeForbidden()
      await expect(
        bluechipSpoke().withdraw(bluechip.wstethPrime, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("approves USDC / USDG to the Bluechip Spoke, not wstETH", async () => {
      for (const token of [USDC, USDG]) {
        await expect(
          erc20().attach(token).approve(bluechipSpokeAddress, 1n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(wstETH).approve(mainSpoke, 1n)
      ).toBeForbidden()
    })

    it("repays USDG / USDC Core on both Spokes, not a collateral reserve", async () => {
      await expect(
        spoke().repay(main.usdgCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().repay(bluechip.usdcCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().repay(bluechip.usdgCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        bluechipSpoke().repay(bluechip.usdcPrime, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        spoke().repay(main.wstethCore, 1n, avatar.address)
      ).toBeForbidden()
    })

    it("does not withdraw a stablecoin reserve or to a stranger on the Bluechip Spoke", async () => {
      await expect(
        bluechipSpoke().withdraw(bluechip.wstethPrime, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        bluechipSpoke().withdraw(bluechip.usdcPrime, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        spoke().withdraw(main.usdcCore, 1n, avatar.address)
      ).toBeForbidden()
    })

    it("approves WETH to the Main Spoke and repays WETH (0) for the avatar only (PUR 3)", async () => {
      await expect(erc20().attach(WETH).approve(mainSpoke, 1n)).toBeAllowed()
      await expect(
        spoke().repay(main.wethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(spoke().repay(main.wethCore, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        erc20().attach(WETH).approve(bluechipSpokeAddress, 1n)
      ).toBeForbidden()
    })

    it("never borrows or supplies", async () => {
      await expect(
        spoke().borrow(main.usdcCore, 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        spoke().borrow(main.wethCore, 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        spoke().supply(main.wstethCore, 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("WETH", () => {
    it("wraps ETH but does not unwrap", async () => {
      await expect(kit.asMember.weth.deposit({ value: 1n })).toBeAllowed()
      await expect(kit.asMember.weth.withdraw(1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Compound v3 cUSDCv3", () => {
    it("approves USDC to cUSDCv3, not wstETH", async () => {
      await expect(
        erc20().attach(USDC).approve(contracts.mainnet.compoundV3.cUsdcV3, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(contracts.mainnet.compoundV3.cUsdcV3, 1n)
      ).toBeForbidden()
    })

    it("repays USDC and withdraws LST collateral", async () => {
      await expect(comet().supply(USDC, 1n)).toBeAllowed()
      await expect(comet().withdraw(wstETH, 1n)).toBeAllowed()
      await expect(comet().withdraw(weETH, 1n)).toBeAllowed()
    })

    it("cannot borrow (withdraw USDC) or supply collateral", async () => {
      await expect(comet().withdraw(USDC, 1n)).toBeForbidden()
      await expect(comet().supply(wstETH, 1n)).toBeForbidden()
      await expect(comet().withdraw(USDT, 1n)).toBeForbidden()
    })
  })

  describe("Morpho vaults: withdraw / redeem to the avatar only", () => {
    for (const address of [
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcPrimeV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ]) {
      it(`redeems from ${address} to the avatar only`, async () => {
        await expect(
          vault(address).redeem(1n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(address).withdraw(1n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(address).redeem(1n, stranger, avatar.address)
        ).toBeForbidden()
      })

      if (address === morpho.kpkUsdcPrimeV2) {
        it(`does not force deallocate ${address}`, async () => {
          await expect(
            vault(address).forceDeallocate(stranger, "0x", 1n, avatar.address)
          ).toBeForbidden(Status.FunctionNotAllowed)
        })
      } else {
        it(`force deallocates ${address} for the avatar only`, async () => {
          await expect(
            vault(address).forceDeallocate(stranger, "0x", 1n, avatar.address)
          ).toBeAllowed()
          await expect(
            vault(address).forceDeallocate(stranger, "0x", 1n, stranger)
          ).toBeForbidden(Status.ParameterNotAllowed)
        })
      }

      it(`never deposits into ${address}`, async () => {
        await expect(vault(address).deposit(1n, avatar.address)).toBeForbidden()
      })
    }
  })

  describe("Morpho vaults: other vaults", () => {
    it("does not withdraw from or force deallocate another vault", async () => {
      await expect(
        vault(stranger).withdraw(1n, avatar.address, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        vault(stranger).forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })
  })

  describe("ether.fi: unwrap and native redeem, no minting", () => {
    const etherfi = () => kit.asMember.etherfi

    it("unwraps weETH, does not wrap", async () => {
      await expect(etherfi().weEth.unwrap(1n)).toBeAllowed()
      await expect(etherfi().weEth.wrap(1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("requests and claims withdrawals through the assistant (delegatecall)", async () => {
      // attach() is typed as the bare contract; at runtime it returns the test wrapper
      const assistant = () =>
        etherfi().assistant.attach(
          etherfiWithdrawalAssistant
        ) as unknown as ReturnType<typeof etherfi>["assistant"]
      await expect(assistant().requestWithdraw.delegateCall(1n)).toBeAllowed()
      await expect(assistant().claimWithdraw.delegateCall(1n)).toBeAllowed()
    })

    it("does not delegatecall v1's assistant (it files with another NAV adapter)", async () => {
      await expect(
        etherfi().assistant.requestWithdraw.delegateCall(1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        etherfi().assistant.claimWithdraw.delegateCall(1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })

    it("does not claim on the WithdrawRequestNFT directly", async () => {
      await expect(
        etherfi().withdrawRequestNft.claimWithdraw(1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        etherfi().withdrawRequestNft.batchClaimWithdraw([1n])
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })

    it("does not request on the LiquidityPool directly, for the avatar or a stranger", async () => {
      await expect(
        etherfi().liquidityPool.requestWithdraw(avatar.address, 1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        etherfi().liquidityPool.requestWithdraw(stranger, 1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })

    it("does not move the withdraw request NFT", async () => {
      const nft = () => etherfi().withdrawRequestNft
      await expect(
        nft().transferFrom(avatar.address, stranger, 1n)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(nft().approve(stranger, 1n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
    })

    it("cannot mint eETH / weETH", async () => {
      await expect(
        etherfi().liquidityPool["deposit()"]({ value: 1n })
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        etherfi().depositAdapter.depositETHForWeETH(ZeroAddress, { value: 1n })
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        etherfi().depositAdapter.depositWETHForWeETH(1n, avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        erc20().attach(eETH).approve(contracts.mainnet.etherfi.weEth, 1n)
      ).toBeForbidden()
      await expect(
        erc20().approve(contracts.mainnet.etherfi.depositAdapter, 1n)
      ).toBeForbidden()
    })
  })

  describe("CowSwap (defi-kit): LSTs to WETH, stablecoins among themselves", () => {
    it("approves the LSTs and stablecoins to the vault relayer, not WETH", async () => {
      for (const token of [wstETH, DAI, USDS]) {
        await expect(
          erc20().attach(token).approve(cowSwap.gpv2VaultRelayer, 1n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(WETH).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeForbidden()
    })

    it("sells LSTs and YB for WETH", async () => {
      for (const token of [stETH, wstETH, weETH, YB]) {
        await expect(cowOrder(token, WETH)).toBeAllowed()
      }
    })

    it("swaps stablecoins among themselves", async () => {
      await expect(cowOrder(USDC, USDG)).toBeAllowed()
      await expect(cowOrder(USDG, USDC)).toBeAllowed()
      await expect(cowOrder(USDC, DAI)).toBeAllowed()
      await expect(cowOrder(USDC, USDS)).toBeAllowed()
      await expect(cowOrder(USDS, DAI)).toBeAllowed()
      await expect(cowOrder(USDC, crvUSD)).toBeAllowed()
      await expect(cowOrder(crvUSD, USDC)).toBeAllowed()
    })

    it("does not sell LSTs or YB for stablecoins", async () => {
      await expect(cowOrder(weETH, USDC)).toBeForbidden()
      await expect(cowOrder(wstETH, USDG)).toBeForbidden()
      await expect(cowOrder(stETH, DAI)).toBeForbidden()
      await expect(cowOrder(YB, crvUSD)).toBeForbidden()
    })

    it("does not buy LSTs, sell WETH, swap stablecoins for WETH or pay a stranger", async () => {
      await expect(cowOrder(USDC, wstETH)).toBeForbidden()
      await expect(cowOrder(wstETH, stETH)).toBeForbidden()
      await expect(cowOrder(WETH, USDC)).toBeForbidden()
      await expect(cowOrder(DAI, WETH)).toBeForbidden()
      await expect(cowOrder(crvUSD, WETH)).toBeForbidden()
      await expect(cowOrder(USDC, USDT)).toBeForbidden()
      await expect(cowOrder(wstETH, WETH, stranger)).toBeForbidden()
      await expect(cowOrder(USDC, DAI, stranger)).toBeForbidden()
    })
  })

  describe("Aave v3 Core and Spark: withdraw to the avatar only", () => {
    for (const [name, pool] of [
      ["Aave v3 Core", () => kit.asMember.aaveV3.poolCoreV3],
      ["Spark", () => kit.asMember.spark.poolV3],
    ] as const) {
      it(`${name}: withdraws WETH, wstETH and weETH to the avatar`, async () => {
        for (const asset of [WETH, wstETH, weETH]) {
          await expect(pool().withdraw(asset, 1n, avatar.address)).toBeAllowed()
        }
      })
      it(`${name}: does not withdraw to a stranger or supply`, async () => {
        await expect(pool().withdraw(WETH, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(pool().supply(WETH, 1n, avatar.address, 0)).toBeForbidden()
      })
    }
  })

  describe("Aave v3 Core: repay USDC / WETH for the avatar, no borrow", () => {
    const pool = () => kit.asMember.aaveV3.poolCoreV3
    const poolAddress = contracts.mainnet.aaveV3.poolCoreV3

    it("approves USDC to the Pool and repays for the avatar", async () => {
      await expect(erc20().attach(USDC).approve(poolAddress, 1n)).toBeAllowed()
      await expect(pool().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
      await expect(erc20().attach(WETH).approve(poolAddress, 1n)).toBeAllowed()
      await expect(pool().repay(WETH, 1n, 2, avatar.address)).toBeAllowed()
    })

    it("does not repay for a stranger, repay another asset or borrow", async () => {
      await expect(pool().repay(USDC, 1n, 2, stranger)).toBeForbidden()
      await expect(pool().repay(WETH, 1n, 2, stranger)).toBeForbidden()
      await expect(pool().borrow(WETH, 1n, 2, 0, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(pool().repay(DAI, 1n, 2, avatar.address)).toBeForbidden()
      await expect(pool().borrow(USDC, 1n, 2, 0, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Aave v3 Prime: repay USDC / WETH, withdraw wstETH to the avatar, no borrow", () => {
    const prime = () => kit.asMember.aaveV3.poolPrimeV3
    const primeAddress = contracts.mainnet.aaveV3.poolPrimeV3

    it("approves USDC to the Prime Pool, not wstETH", async () => {
      await expect(erc20().attach(USDC).approve(primeAddress, 1n)).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(primeAddress, 1n)
      ).toBeForbidden()
    })

    it("repays USDC for the avatar and withdraws wstETH to the avatar", async () => {
      await expect(prime().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
      await expect(prime().withdraw(wstETH, 1n, avatar.address)).toBeAllowed()
      await expect(erc20().attach(WETH).approve(primeAddress, 1n)).toBeAllowed()
      await expect(prime().repay(WETH, 1n, 2, avatar.address)).toBeAllowed()
      await expect(prime().repay(WETH, 1n, 2, stranger)).toBeForbidden()
    })

    it("does not repay for or withdraw to a stranger, withdraw USDC, supply or borrow", async () => {
      await expect(prime().repay(USDC, 1n, 2, stranger)).toBeForbidden()
      await expect(prime().withdraw(wstETH, 1n, stranger)).toBeForbidden()
      await expect(prime().withdraw(USDC, 1n, avatar.address)).toBeForbidden()
      await expect(prime().supply(wstETH, 1n, avatar.address, 0)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        prime().borrow(USDC, 1n, 2, 0, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("Spark: repay DAI / USDC / USDS / WETH for the avatar, no borrow", () => {
    const spark = () => kit.asMember.spark.poolV3
    const sparkAddress = contracts.mainnet.spark.poolV3

    it("approves DAI, USDC, USDS and WETH to the Pool and repays for the avatar", async () => {
      for (const token of [DAI, USDC, USDS, WETH]) {
        await expect(
          erc20().attach(token).approve(sparkAddress, 1n)
        ).toBeAllowed()
        await expect(spark().repay(token, 1n, 2, avatar.address)).toBeAllowed()
      }
    })

    it("does not repay for a stranger, repay USDT or borrow", async () => {
      await expect(spark().repay(DAI, 1n, 2, stranger)).toBeForbidden()
      await expect(spark().repay(USDT, 1n, 2, avatar.address)).toBeForbidden()
      await expect(spark().borrow(DAI, 1n, 2, 0, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(spark().repay(WETH, 1n, 2, stranger)).toBeForbidden()
    })
  })

  describe("E-mode (PUR 3): leave only", () => {
    for (const [name, pool] of [
      ["Aave v3 Core", () => kit.asMember.aaveV3.poolCoreV3],
      ["Aave v3 Prime", () => kit.asMember.aaveV3.poolPrimeV3],
      ["Spark", () => kit.asMember.spark.poolV3],
    ] as const) {
      it(`${name}: sets E-mode 0, never enters a category`, async () => {
        await expect(pool().setUserEMode(0)).toBeAllowed()
        await expect(pool().setUserEMode(1)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      })
    }
  })

  describe("Compound v3 cWETHv3 (PUR 3): repay WETH, withdraw LST collateral", () => {
    it("approves WETH to cWETHv3, not the LSTs", async () => {
      await expect(erc20().attach(WETH).approve(cWethV3, 1n)).toBeAllowed()
      await expect(erc20().attach(wstETH).approve(cWethV3, 1n)).toBeForbidden()
    })

    it("repays WETH and withdraws wstETH / weETH", async () => {
      await expect(wethComet().supply(WETH, 1n)).toBeAllowed()
      await expect(wethComet().withdraw(wstETH, 1n)).toBeAllowed()
      await expect(wethComet().withdraw(weETH, 1n)).toBeAllowed()
    })

    it("cannot borrow (withdraw WETH), supply collateral or use the To variants", async () => {
      await expect(wethComet().withdraw(WETH, 1n)).toBeForbidden(
        Status.OrViolation
      )
      await expect(wethComet().supply(wstETH, 1n)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(wethComet().withdrawTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("oiv.leverage deleverageAavePosition (PUR 3): Kyber LST -> WETH, 2% cap", () => {
    it("delegatecalls on Aave v3 Core / Prime with wstETH / weETH up to 2%", async () => {
      await expect(deleverage()).toBeAllowed()
      await expect(deleverage({ pool: poolPrimeV3 })).toBeAllowed()
      await expect(
        deleverage({
          collateral: weETH,
          swapCalldata: kyberSwap({ srcToken: weETH }),
        })
      ).toBeAllowed()
    })

    it("does not go above the 2% cap", async () => {
      await expect(
        deleverage({ maxSwapPriceImpact: 20000000000000001n })
      ).toBeForbidden(Status.ParameterGreaterThanAllowed)
      await expect(
        deleverage({ maxSwapPriceImpact: 50000000000000000n })
      ).toBeForbidden(Status.ParameterGreaterThanAllowed)
    })

    it("does not deleverage on another pool or swap to another receiver / target", async () => {
      await expect(
        deleverage({ pool: contracts.mainnet.spark.poolV3 })
      ).toBeForbidden(Status.OrViolation)
      await expect(deleverage({ swapTarget: stranger })).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        deleverage({ swapCalldata: kyberSwap({ dstReceiver: stranger }) })
      ).toBeForbidden()
      await expect(
        deleverage({ swapCalldata: kyberSwap({ srcReceiver: stranger }) })
      ).toBeForbidden()
      await expect(
        deleverage({ swapCalldata: kyberSwap({ callTarget: stranger }) })
      ).toBeForbidden()
      await expect(
        deleverage({ swapCalldata: kyberSwap({ dstToken: USDC }) })
      ).toBeForbidden()
    })

    it("does not leverage up", async () => {
      await expect(
        kit.asMember.oiv.leverage.leverageAavePosition.delegateCall(
          poolCoreV3,
          wstETH,
          1n,
          0n,
          1
        )
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("Morpho Blue: repay and withdraw collateral on the three markets, no borrow", () => {
    const morphoBlue = contracts.mainnet.morpho.morphoBlue
    const blue = () => kit.asMember.morpho.morphoBlue
    const wstethUsdcA = {
      loanToken: USDC,
      collateralToken: wstETH,
      oracle: morpho.oracleWstEthUsdc,
      irm: morpho.adaptativeCurveIrm,
      lltv: "860000000000000000",
    }
    const markets = [
      wstethUsdcA,
      { ...wstethUsdcA, oracle: morpho.oracleWstEthUsdcV2 },
      {
        ...wstethUsdcA,
        collateralToken: weETH,
        oracle: morpho.oracleWeEthUsdc,
      },
    ]

    it("approves USDC to Morpho Blue, not the collateral", async () => {
      await expect(erc20().attach(USDC).approve(morphoBlue, 1n)).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(morphoBlue, 1n)
      ).toBeForbidden()
    })

    it("repays for the avatar and withdraws collateral to the avatar", async () => {
      for (const m of markets) {
        await expect(
          blue().repay(m, 1n, 0n, avatar.address, "0x")
        ).toBeAllowed()
        await expect(
          blue().withdrawCollateral(m, 1n, avatar.address, avatar.address)
        ).toBeAllowed()
      }
    })

    it("does not borrow, supply collateral or act for / pay a stranger", async () => {
      for (const m of markets) {
        await expect(
          blue().borrow(m, 1n, 0n, avatar.address, avatar.address)
        ).toBeForbidden(Status.FunctionNotAllowed)
        await expect(
          blue().supplyCollateral(m, 1n, avatar.address, "0x")
        ).toBeForbidden(Status.FunctionNotAllowed)
        await expect(blue().repay(m, 1n, 0n, stranger, "0x")).toBeForbidden()
        await expect(
          blue().withdrawCollateral(m, 1n, avatar.address, stranger)
        ).toBeForbidden()
      }
    })

    it("does not act on another market", async () => {
      const other = { ...wstethUsdcA, lltv: "915000000000000000" }
      await expect(
        blue().repay(other, 1n, 0n, avatar.address, "0x")
      ).toBeForbidden()
      await expect(
        blue().withdrawCollateral(other, 1n, avatar.address, avatar.address)
      ).toBeForbidden()
    })
  })

  describe("Compound v3 ciUSDCv3: repay USDC, withdraw wstETH", () => {
    const ci = () => kit.asMember.compoundV3.comet.attach(compoundV3.ciUSDCv3)

    it("approves USDC to ciUSDCv3, not wstETH", async () => {
      await expect(
        erc20().attach(USDC).approve(compoundV3.ciUSDCv3, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(compoundV3.ciUSDCv3, 1n)
      ).toBeForbidden()
    })

    it("repays USDC and withdraws wstETH", async () => {
      await expect(ci().supply(USDC, 1n)).toBeAllowed()
      await expect(ci().withdraw(wstETH, 1n)).toBeAllowed()
    })

    it("cannot borrow (withdraw USDC), supply collateral or use the To / From variants", async () => {
      await expect(ci().withdraw(USDC, 1n)).toBeForbidden()
      await expect(ci().supply(wstETH, 1n)).toBeForbidden()
      await expect(ci().withdrawTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Sky: USDC to DAI / USDS for a repay, to the avatar only", () => {
    const lite = () => kit.asMember.spark.litePsmUsdcA
    const wrapper = () => kit.asMember.spark.UsdsPsmWrapper

    it("approves USDC to the LitePSM and the wrapper, not DAI / USDS", async () => {
      await expect(
        erc20().attach(USDC).approve(contracts.mainnet.spark.litePsmUsdcA, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(contracts.mainnet.spark.UsdsPsmWrapper, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(DAI).approve(contracts.mainnet.spark.litePsmUsdcA, 1n)
      ).toBeForbidden()
    })

    it("sells USDC for DAI / USDS to the avatar", async () => {
      await expect(lite().sellGem(avatar.address, 1n)).toBeAllowed()
      await expect(wrapper().sellGem(avatar.address, 1n)).toBeAllowed()
    })

    it("does not pay a stranger, buy USDC or use the no-fee variants", async () => {
      await expect(lite().sellGem(stranger, 1n)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(wrapper().sellGem(stranger, 1n)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(lite().buyGem(avatar.address, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(wrapper().buyGem(avatar.address, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(lite().sellGemNoFee(avatar.address, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Origin ARM (WETH): nothing (redeem stays with MANAGER)", () => {
    const arm = () => kit.asMember.origin.armWeth
    it("does not request or claim a redeem", async () => {
      await expect(arm().requestRedeem(1n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
      await expect(arm().claimRedeem(0n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
    })
    it("does not delegatecall the redeem assistant", async () => {
      const assistant = () => kit.asMember.origin.armWethAssistant
      await expect(assistant().requestRedeem.delegateCall(1n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
      await expect(assistant().claimRedeem.delegateCall(0n)).toBeForbidden(
        Status.TargetAddressNotAllowed
      )
    })
    it("never deposits", async () => {
      await expect(arm()["deposit(uint256)"](1n)).toBeForbidden()
      await expect(
        erc20().attach(WETH).approve(contracts.mainnet.origin.armWeth, 1n)
      ).toBeForbidden()
    })
  })

  describe("YieldBasis yb-WETH: emergency_withdraw only, to the avatar", () => {
    const lt = () => kit.asMember.yieldBasis.ybWeth
    it("emergency-withdraws to the avatar", async () => {
      await expect(
        erc20().attach(crvUSD).approve(contracts.mainnet.yieldBasis.ybWeth, 1n)
      ).toBeAllowed()
      await expect(
        lt()["emergency_withdraw(uint256,address)"](1n, avatar.address)
      ).toBeAllowed()
    })
    it("does not withdraw (caller-set min_assets), emergency-withdraw to a stranger or deposit", async () => {
      await expect(
        lt()["withdraw(uint256,uint256,address)"](1n, 0n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        lt()["withdraw(uint256,uint256,address)"](1n, 0n, stranger)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        lt()["emergency_withdraw(uint256,address)"](1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        lt()["deposit(uint256,uint256,uint256,address)"](
          1n,
          1n,
          0n,
          avatar.address
        )
      ).toBeForbidden()
    })
  })

  describe("YieldBasis yb-WETH gauge: unstake to the avatar only", () => {
    const gauge = () => kit.asMember.yieldBasis.ybWethGauge

    it("unstakes to the avatar", async () => {
      await expect(
        gauge().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        gauge().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("does not unstake to a stranger or from another owner", async () => {
      await expect(
        gauge().withdraw(1n, stranger, avatar.address)
      ).toBeForbidden()
      await expect(gauge().redeem(1n, avatar.address, stranger)).toBeForbidden()
    })

    it("does not stake, approve the gauge or claim YB", async () => {
      await expect(
        erc20()
          .attach(contracts.mainnet.yieldBasis.ybWeth)
          .approve(contracts.mainnet.yieldBasis.ybWethGauge, 1n)
      ).toBeForbidden()
      await expect(gauge().deposit(1n, avatar.address)).toBeForbidden()
      await expect(
        gauge()["claim(address,address)"](YB, avatar.address)
      ).toBeForbidden()
    })

    it("sells YB for WETH on CowSwap, never buys it", async () => {
      await expect(cowOrder(YB, WETH)).toBeAllowed()
      await expect(cowOrder(WETH, YB)).toBeForbidden()
    })
  })
})
