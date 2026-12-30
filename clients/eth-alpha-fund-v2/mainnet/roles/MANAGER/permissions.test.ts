import {
  AbiCoder,
  id,
  keccak256,
  parseEther,
  parseUnits,
  toUtf8Bytes,
  ZeroAddress,
  ZeroHash,
} from "ethers"
import { ContractFactories, KnownContracts } from "@gnosis-guild/zodiac"
import {
  advanceTime,
  applyPermissions,
  execThroughRole,
  wrapEth,
} from "@/test/helpers"
import { revert, snapshot } from "@/test/snapshot"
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
  MORPHO,
  morpho,
  stETH,
  USDC,
  USDG,
  USDS,
  USDT,
  WETH,
  weETH,
  wstETH,
  YB,
} from "@/addresses/eth"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
  etherfiWithdrawalAssistant,
  safeMigration150,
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
const comet = () =>
  kit.asMember.compoundV3.comet.attach(contracts.mainnet.compoundV3.cUsdcV3)
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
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
  feeReceivers = [] as string[],
  feeAmounts = [] as bigint[],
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
          feeReceivers,
          feeAmounts,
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

const deleverageArgs = ({
  pool = poolCoreV3 as string,
  collateral = wstETH as string,
  maxSwapPriceImpact = 50000000000000000n,
  swapTarget = kyberswap.metaAggregationRouterV2 as string,
  swapCalldata = kyberSwap(),
} = {}) =>
  [pool, collateral, 0n, maxSwapPriceImpact, swapTarget, swapCalldata] as const
const deleverage = (args: Parameters<typeof deleverageArgs>[0] = {}) =>
  kit.asMember.oiv.leverage.deleverageAavePosition.delegateCall(
    ...deleverageArgs(args)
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

  describe("Aave v3 Core and Spark: supply WETH / LSTs, borrow WETH (PUR 3)", () => {
    for (const [name, pool] of [
      ["Aave v3 Core", () => kit.asMember.aaveV3.poolCoreV3],
      ["Spark", () => kit.asMember.spark.poolV3],
    ] as const) {
      it(`${name}: supplies and withdraws WETH for the avatar`, async () => {
        await expect(pool().supply(WETH, 1n, avatar.address, 0)).toBeAllowed()
        await expect(pool().withdraw(WETH, 1n, avatar.address)).toBeAllowed()
      })
      it(`${name}: borrows and repays WETH for the avatar`, async () => {
        await expect(
          pool().borrow(WETH, 1n, 2, 0, avatar.address)
        ).toBeAllowed()
        await expect(pool().repay(WETH, 1n, 2, avatar.address)).toBeAllowed()
      })
      it(`${name}: does not borrow or repay WETH for a stranger, nor borrow an LST`, async () => {
        await expect(pool().borrow(WETH, 1n, 2, 0, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(pool().repay(WETH, 1n, 2, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(
          pool().borrow(wstETH, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      })
      it(`${name}: sets E-mode 0 or 1 only`, async () => {
        await expect(pool().setUserEMode(0)).toBeAllowed()
        await expect(pool().setUserEMode(1)).toBeAllowed()
        await expect(pool().setUserEMode(3)).toBeForbidden(Status.OrViolation)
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

    it("approves eETH to weETH only, not to the LiquidityPool or a stranger", async () => {
      await expect(
        erc20().attach(eETH).approve(contracts.mainnet.etherfi.weEth, 1n)
      ).toBeAllowed()
      await expect(
        erc20()
          .attach(eETH)
          .approve(contracts.mainnet.etherfi.liquidityPool, 1n)
      ).toBeForbidden()
      await expect(erc20().attach(eETH).approve(stranger, 1n)).toBeForbidden()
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

    it("does not delegatecall into other ether.fi contracts", async () => {
      await expect(etherfi().weEth.wrap.delegateCall(1n)).toBeForbidden(
        Status.DelegateCallNotAllowed
      )
      await expect(
        etherfi().liquidityPool["deposit()"].delegateCall({ value: 1n })
      ).toBeForbidden(Status.DelegateCallNotAllowed)
    })

    it("stakes ETH for weETH through the deposit adapter", async () => {
      await expect(
        etherfi().depositAdapter.depositETHForWeETH(ZeroAddress, { value: 1n })
      ).toBeAllowed()
    })

    it("stakes WETH for weETH through the deposit adapter, referral = avatar", async () => {
      await expect(
        erc20().approve(contracts.mainnet.etherfi.depositAdapter, 1n)
      ).toBeAllowed()
      await expect(
        etherfi().depositAdapter.depositWETHForWeETH(1n, avatar.address)
      ).toBeAllowed()
      await expect(
        etherfi().depositAdapter.depositWETHForWeETH(1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("approves only WETH to the deposit adapter", async () => {
      for (const token of [stETH, wstETH, eETH]) {
        await expect(
          erc20()
            .attach(token)
            .approve(contracts.mainnet.etherfi.depositAdapter, 1n)
        ).toBeForbidden()
      }
    })

    it("does not request withdrawals on the LiquidityPool directly", async () => {
      await expect(
        etherfi().liquidityPool.requestWithdraw(avatar.address, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        etherfi().liquidityPool.requestWithdraw(stranger, 1n)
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

    it("approves WETH to the Main Spoke (PUR 3 repay)", async () => {
      await expect(
        erc20().attach(WETH).approve(mainSpokeAddress, 1n)
      ).toBeAllowed()
    })

    it("does not approve WETH or weETH to the Bluechip Spoke", async () => {
      await expect(
        erc20().attach(WETH).approve(bluechipSpokeAddress, 1n)
      ).toBeForbidden()
      await expect(
        erc20().attach(weETH).approve(bluechipSpokeAddress, 1n)
      ).toBeForbidden()
    })
  })

  describe("Origin ARM (WETH): deposit direct, redeem through the assistant", () => {
    const arm = () => kit.asMember.origin.armWeth
    const assistant = () => kit.asMember.origin.armWethAssistant
    const adapter = () => kit.asMember.origin.armWethAssistedBalanceAdapter

    it("approves WETH to the ARM only", async () => {
      await expect(
        erc20().attach(WETH).approve(contracts.mainnet.origin.armWeth, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(contracts.mainnet.origin.armWeth, 1n)
      ).toBeForbidden()
    })

    it("deposits for the caller", async () => {
      await expect(arm()["deposit(uint256)"](1n)).toBeAllowed()
    })

    it("requests and claims a redeem through the assistant (delegatecall)", async () => {
      await expect(assistant().requestRedeem.delegateCall(1n)).toBeAllowed()
      await expect(assistant().claimRedeem.delegateCall(0n)).toBeAllowed()
    })

    it("files the request with the NAV adapter, refiles it after evict and pays the avatar on claim", async () => {
      const weth = kit.asMember.weth
      const amount = parseEther("1")
      const snapshotId = await snapshot()
      try {
        await wrapEth(amount)
        await weth.approve(contracts.mainnet.origin.armWeth, amount)
        await arm()["deposit(uint256)"](amount)
        const shares = await arm().balanceOf(avatar.address)
        const wethBefore = await weth.balanceOf(avatar.address)

        await assistant().requestRedeem.delegateCall(shares)
        const filed = await adapter().requestIdsOf(avatar.address)
        expect(filed.length).toBe(1)
        const { owed } = await adapter().requestValue(avatar.address, filed[0]!)
        expect(owed).toBeGreaterThan((amount * 999n) / 1000n)

        // evict drops the entry, submit files it again
        await adapter().evict(
          AbiCoder.defaultAbiCoder().encode(["uint256"], [filed[0]!])
        )
        expect((await adapter().requestIdsOf(avatar.address)).length).toBe(0)
        await adapter().submit(filed[0]!)
        expect((await adapter().requestIdsOf(avatar.address)).length).toBe(1)

        await advanceTime(Number(await arm().claimDelay()))
        await assistant().claimRedeem.delegateCall(filed[0]!)
        expect((await adapter().requestIdsOf(avatar.address)).length).toBe(0)
        const wethAfter = await weth.balanceOf(avatar.address)
        expect(wethAfter - wethBefore).toBe(owed)
      } finally {
        await revert(snapshotId)
      }
    }, 180_000)

    it("does not request or claim a redeem on the ARM directly", async () => {
      await expect(arm().requestRedeem(1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(arm().claimRedeem(0n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })

    it("does not delegatecall into the ARM or its adapter, or send ETH to the assistant", async () => {
      await expect(arm()["deposit(uint256)"].delegateCall(1n)).toBeForbidden(
        Status.DelegateCallNotAllowed
      )
      await expect(adapter().submit.delegateCall(1n)).toBeForbidden(
        Status.DelegateCallNotAllowed
      )
      await expect(
        // the typings reject a value here because the function is not payable
        assistant().requestRedeem.delegateCall(1n, { value: 1n } as {})
      ).toBeForbidden(Status.SendNotAllowed)
    })

    it("recovers the avatar's own redeem-request adapter entries, nothing broader", async () => {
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

  describe("Aave v4 Main Spoke: wstETH / weETH collateral, USDC / USDG / WETH debt", () => {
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

    it("borrows and repays WETH (0) for the avatar (PUR 3)", async () => {
      await expect(
        mainSpoke().borrow(main.wethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        mainSpoke().repay(main.wethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        mainSpoke().withdraw(main.wethCore, 1n, avatar.address)
      ).toBeForbidden()
    })

    it("does not borrow an LST reserve or for a stranger", async () => {
      await expect(
        mainSpoke().borrow(main.wstethCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        mainSpoke().borrow(main.wethCore, 1n, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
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

    it("does not borrow wstETH, WETH (0, not borrowable there) or for a stranger", async () => {
      await expect(
        bluechipSpoke().borrow(bluechip.wstethPrime, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        bluechipSpoke().borrow(0, 1n, avatar.address)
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
          erc20()
            .attach(token)
            .approve(contracts.mainnet.compoundV3.cUsdcV3, 1n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(WETH).approve(contracts.mainnet.compoundV3.cUsdcV3, 1n)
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

  describe("Compound v3 cWETHv3 (PUR 3): wstETH / weETH collateral, WETH debt", () => {
    it("approves wstETH / weETH / WETH to cWETHv3, not USDC or a stranger", async () => {
      for (const token of [wstETH, weETH, WETH]) {
        await expect(erc20().attach(token).approve(cWethV3, 1n)).toBeAllowed()
      }
      await expect(erc20().attach(USDC).approve(cWethV3, 1n)).toBeForbidden()
      await expect(erc20().attach(WETH).approve(stranger, 1n)).toBeForbidden()
    })

    it("supplies and withdraws wstETH / weETH / WETH (withdraw WETH borrows)", async () => {
      for (const token of [wstETH, weETH, WETH]) {
        await expect(wethComet().supply(token, 1n)).toBeAllowed()
        await expect(wethComet().withdraw(token, 1n)).toBeAllowed()
      }
    })

    it("does not supply other assets or use the To / From variants", async () => {
      await expect(wethComet().supply(USDC, 1n)).toBeForbidden(
        Status.OrViolation
      )
      await expect(wethComet().withdraw(stETH, 1n)).toBeForbidden(
        Status.OrViolation
      )
      await expect(wethComet().supplyTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(wethComet().withdrawTo(stranger, WETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        wethComet().withdrawFrom(avatar.address, stranger, WETH, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("Aave v3 Prime: WETH debt and E-mode (PUR 3)", () => {
    const prime = () => kit.asMember.aaveV3.poolPrimeV3

    it("approves WETH to the Prime Pool and borrows / repays WETH for the avatar", async () => {
      await expect(erc20().attach(WETH).approve(poolPrimeV3, 1n)).toBeAllowed()
      await expect(prime().borrow(WETH, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(prime().repay(WETH, 1n, 2, avatar.address)).toBeAllowed()
    })

    it("does not borrow WETH for a stranger", async () => {
      await expect(prime().borrow(WETH, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("sets E-mode 0 or 1 only", async () => {
      await expect(prime().setUserEMode(0)).toBeAllowed()
      await expect(prime().setUserEMode(1)).toBeAllowed()
      await expect(prime().setUserEMode(2)).toBeForbidden(Status.OrViolation)
    })
  })

  describe("oiv.leverage deleverageAavePosition (PUR 3): Kyber LST -> WETH, 5% cap", () => {
    it("delegatecalls on Aave v3 Core / Prime with wstETH / weETH up to 5%", async () => {
      await expect(deleverage()).toBeAllowed()
      await expect(
        deleverage({
          pool: poolPrimeV3,
          maxSwapPriceImpact: 10000000000000000n,
        })
      ).toBeAllowed()
      await expect(
        deleverage({
          collateral: weETH,
          swapCalldata: kyberSwap({ srcToken: weETH }),
        })
      ).toBeAllowed()
    })

    it("does not go above the 5% cap", async () => {
      await expect(
        deleverage({ maxSwapPriceImpact: 50000000000000001n })
      ).toBeForbidden(Status.ParameterGreaterThanAllowed)
    })

    it("does not deleverage on another pool or collateral", async () => {
      await expect(
        deleverage({ pool: contracts.mainnet.spark.poolV3 })
      ).toBeForbidden(Status.OrViolation)
      await expect(deleverage({ collateral: USDC })).toBeForbidden(
        Status.OrViolation
      )
    })

    it("does not swap through another target, to another receiver or with fees", async () => {
      await expect(deleverage({ swapTarget: stranger })).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        deleverage({ swapCalldata: kyberSwap({ dstReceiver: avatar.address }) })
      ).toBeForbidden()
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
      await expect(
        deleverage({
          swapCalldata: kyberSwap({
            feeReceivers: [stranger],
            feeAmounts: [1n],
          }),
        })
      ).toBeForbidden()
    })

    it("does not leverage up (leverageAavePosition stays closed)", async () => {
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

  describe("Morpho vault kpk USDC Yield RWA (defi-kit)", () => {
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

  describe("CARRY_TRADE_MANAGER pass-through: WETH carry sink kpk ETH Yield v2", () => {
    const ethYield = () => vault(morpho.kpkEthYieldV2)

    it("withdraws and redeems for the avatar", async () => {
      await expect(
        ethYield().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        ethYield().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("does not withdraw or redeem to or from a stranger", async () => {
      await expect(
        ethYield().withdraw(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        ethYield().redeem(1n, avatar.address, stranger)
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
        erc20().attach(USDS).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(USDT).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeForbidden()
    })

    it("swaps DAI and USDS with the other stablecoins only", async () => {
      await expect(cowOrder(DAI, USDC)).toBeAllowed()
      await expect(cowOrder(USDC, USDS)).toBeAllowed()
      await expect(cowOrder(USDS, DAI)).toBeAllowed()
      await expect(cowOrder(crvUSD, DAI)).toBeAllowed()
      await expect(cowOrder(DAI, wstETH)).toBeForbidden()
      await expect(cowOrder(USDS, WETH)).toBeForbidden()
      await expect(cowOrder(DAI, USDC, stranger)).toBeForbidden()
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

  describe("CARRY_TRADE_MANAGER pass-through: Aave v3 Core USDC debt", () => {
    const pool = () => kit.asMember.aaveV3.poolCoreV3
    const poolAddress = contracts.mainnet.aaveV3.poolCoreV3

    it("approves USDC to the Pool for the repay", async () => {
      await expect(
        erc20().attach(USDC).approve(poolAddress, parseUnits("1", 6))
      ).toBeAllowed()
    })

    it("supplies wstETH / weETH and enables them as collateral", async () => {
      for (const token of [wstETH, weETH]) {
        await expect(pool().supply(token, 1n, avatar.address, 0)).toBeAllowed()
        await expect(
          pool().setUserUseReserveAsCollateral(token, true)
        ).toBeAllowed()
      }
    })

    it("borrows and repays USDC for the avatar", async () => {
      await expect(pool().borrow(USDC, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(pool().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
    })

    it("does not borrow or repay USDC for a stranger, nor borrow USDT / USDG", async () => {
      await expect(pool().borrow(USDC, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().repay(USDC, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      for (const asset of [USDT, USDG]) {
        await expect(
          pool().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
    })
  })

  describe("CARRY_TRADE_MANAGER pass-through: Compound v3 ciUSDCv3", () => {
    const ci = () => kit.asMember.compoundV3.comet.attach(compoundV3.ciUSDCv3)

    it("approves wstETH / USDC to ciUSDCv3, not weETH", async () => {
      for (const token of [wstETH, USDC]) {
        await expect(
          erc20().attach(token).approve(compoundV3.ciUSDCv3, 1n)
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(weETH).approve(compoundV3.ciUSDCv3, 1n)
      ).toBeForbidden()
    })

    it("supplies and withdraws wstETH / USDC", async () => {
      for (const token of [wstETH, USDC]) {
        await expect(ci().supply(token, 1n)).toBeAllowed()
        await expect(ci().withdraw(token, 1n)).toBeAllowed()
      }
    })

    it("does not supply weETH or use the To variants", async () => {
      await expect(ci().supply(weETH, 1n)).toBeForbidden(Status.OrViolation)
      await expect(ci().withdraw(weETH, 1n)).toBeForbidden(Status.OrViolation)
      await expect(ci().supplyTo(stranger, wstETH, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(ci().withdrawTo(stranger, USDC, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })

  describe("Curve USDG/USDC (Manager Safe only)", () => {
    const curve = () => kit.asMember.curve.usdgUsdcPool
    const curvePool = contracts.mainnet.curve.usdgUsdcPool

    it("approves USDC / USDG to the pool, not USDT", async () => {
      for (const token of [USDC, USDG]) {
        await expect(
          erc20().attach(token).approve(curvePool, parseUnits("1", 6))
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(USDT).approve(curvePool, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("swaps USDG -> USDC and USDC -> USDG", async () => {
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](0, 1, 1000000n, 0n)
      ).toBeAllowed()
      await expect(
        curve()["exchange(int128,int128,uint256,uint256)"](1, 0, 1000000n, 0n)
      ).toBeAllowed()
    })

    it("does not swap other indices, to a receiver or add liquidity", async () => {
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
      await expect(
        curve()["add_liquidity(uint256[],uint256)"]([1n, 1n], 0n)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("CARRY_TRADE_MANAGER pass-through: Morpho vault kpk USDC Prime v2 (defi-kit)", () => {
    const prime = () => vault(morpho.kpkUsdcPrimeV2)

    it("approves USDC to the vault, not WETH", async () => {
      await expect(
        erc20().attach(USDC).approve(morpho.kpkUsdcPrimeV2, 1n)
      ).toBeAllowed()
      await expect(
        erc20().attach(WETH).approve(morpho.kpkUsdcPrimeV2, 1n)
      ).toBeForbidden()
    })

    it("deposits, withdraws and redeems for the avatar", async () => {
      await expect(prime().deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        prime().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        prime().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("does not deposit for, withdraw to or redeem from a stranger", async () => {
      await expect(prime().deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        prime().withdraw(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(prime().redeem(1n, avatar.address, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("does not force deallocate on Prime v2", async () => {
      await expect(
        prime().forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("CARRY_TRADE_MANAGER pass-through: Aave v3 Prime wstETH collateral, USDC debt", () => {
    const prime = () => kit.asMember.aaveV3.poolPrimeV3
    const primePool = contracts.mainnet.aaveV3.poolPrimeV3

    it("approves wstETH and USDC to the Prime Pool", async () => {
      for (const token of [wstETH, USDC]) {
        await expect(erc20().attach(token).approve(primePool, 1n)).toBeAllowed()
      }
    })

    it("supplies wstETH, enables it as collateral, withdraws, borrows and repays USDC", async () => {
      await expect(prime().supply(wstETH, 1n, avatar.address, 0)).toBeAllowed()
      await expect(
        prime().setUserUseReserveAsCollateral(wstETH, true)
      ).toBeAllowed()
      await expect(prime().withdraw(wstETH, 1n, avatar.address)).toBeAllowed()
      await expect(prime().borrow(USDC, 1n, 2, 0, avatar.address)).toBeAllowed()
      await expect(prime().repay(USDC, 1n, 2, avatar.address)).toBeAllowed()
    })

    it("does not act for a stranger, supply weETH or borrow anything but USDC / WETH", async () => {
      await expect(prime().supply(wstETH, 1n, stranger, 0)).toBeForbidden()
      await expect(prime().borrow(USDC, 1n, 2, 0, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(prime().repay(USDC, 1n, 2, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(prime().supply(weETH, 1n, avatar.address, 0)).toBeForbidden()
      for (const asset of [USDT, USDG]) {
        await expect(
          prime().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
    })
  })

  describe("CARRY_TRADE_MANAGER pass-through: Spark DAI / USDC / USDS debt", () => {
    const spark = () => kit.asMember.spark.poolV3
    const sparkPool = contracts.mainnet.spark.poolV3

    it("approves DAI, USDC and USDS to the Pool for the repay", async () => {
      for (const token of [DAI, USDC, USDS]) {
        await expect(erc20().attach(token).approve(sparkPool, 1n)).toBeAllowed()
      }
    })

    it("supplies wstETH / weETH as collateral and borrows / repays DAI, USDC, USDS", async () => {
      for (const token of [wstETH, weETH]) {
        await expect(spark().supply(token, 1n, avatar.address, 0)).toBeAllowed()
        await expect(
          spark().setUserUseReserveAsCollateral(token, true)
        ).toBeAllowed()
      }
      for (const asset of [DAI, USDC, USDS]) {
        await expect(
          spark().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeAllowed()
        await expect(spark().repay(asset, 1n, 2, avatar.address)).toBeAllowed()
      }
    })

    it("does not borrow for a stranger, nor USDT", async () => {
      for (const asset of [DAI, USDC, USDS]) {
        await expect(spark().borrow(asset, 1n, 2, 0, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(spark().repay(asset, 1n, 2, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
      for (const asset of [USDT]) {
        await expect(
          spark().borrow(asset, 1n, 2, 0, avatar.address)
        ).toBeForbidden()
      }
    })
  })

  describe("CARRY_TRADE_MANAGER pass-through: Morpho Blue wstETH/USDC and weETH/USDC markets", () => {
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

    it("approves wstETH, weETH and USDC to Morpho Blue", async () => {
      for (const token of [wstETH, weETH, USDC]) {
        await expect(
          erc20().attach(token).approve(morphoBlue, 1n)
        ).toBeAllowed()
      }
    })

    it("supplies / withdraws collateral and borrows / repays for the avatar", async () => {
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
          blue().withdrawCollateral(m, 1n, avatar.address, avatar.address)
        ).toBeAllowed()
      }
    })

    it("does not borrow to or for a stranger, or on another market", async () => {
      for (const m of markets) {
        await expect(
          blue().borrow(m, 1n, 0n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
        await expect(
          blue().withdrawCollateral(m, 1n, avatar.address, stranger)
        ).toBeForbidden(Status.ParameterNotAllowed)
      }
      await expect(
        blue().borrow(
          { ...wstethUsdcA, lltv: "915000000000000000" },
          1n,
          0n,
          avatar.address,
          avatar.address
        )
      ).toBeForbidden()
    })
  })

  describe("CARRY_TRADE_MANAGER pass-through: Sky LitePSM and UsdsPsmWrapper", () => {
    const lite = () => kit.asMember.spark.litePsmUsdcA
    const usdsPsm = () => kit.asMember.spark.UsdsPsmWrapper

    it("approves DAI / USDC to the LitePSM and USDS / USDC to the wrapper", async () => {
      for (const token of [DAI, USDC]) {
        await expect(
          erc20()
            .attach(token)
            .approve(contracts.mainnet.spark.litePsmUsdcA, 1n)
        ).toBeAllowed()
      }
      for (const token of [USDS, USDC]) {
        await expect(
          erc20()
            .attach(token)
            .approve(contracts.mainnet.spark.UsdsPsmWrapper, 1n)
        ).toBeAllowed()
      }
    })

    it("sells and buys USDC for the avatar, not for a stranger", async () => {
      for (const psm of [lite, usdsPsm]) {
        await expect(psm().sellGem(avatar.address, 1n)).toBeAllowed()
        await expect(psm().buyGem(avatar.address, 1n)).toBeAllowed()
        await expect(psm().sellGem(stranger, 1n)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(psm().buyGem(stranger, 1n)).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })

    it("does not use the no-fee variants", async () => {
      await expect(lite().sellGemNoFee(avatar.address, 1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
    })
  })
  // Last: an allowed migration may run on the test avatar
  describe("Safe 1.5.0 upgrade through SafeMigration", () => {
    const migrateWithFallbackHandler = "0xed007fc6"
    const migrateSingleton = "0xf6682ab0"
    const migrateL2WithFallbackHandler = "0x68cb3d94"
    const migrateL2Singleton = "0x07f464a4"

    // execThroughRole reverts at estimateGas, where ethers leaves the Roles error undecoded;
    // decode it so the matchers can read the status.
    const rolesInterface =
      ContractFactories[KnownContracts.ROLES_V2].createInterface()
    const exec = (tx: Parameters<typeof execThroughRole>[0]) =>
      execThroughRole(tx).catch((error) => {
        throw typeof error?.data === "string"
          ? rolesInterface.makeError(error.data, error.transaction)
          : error
      })

    it("lets a plain call through the role, where the delegatecall-only library reverts", async () => {
      await expect(
        exec({ to: safeMigration150, data: migrateWithFallbackHandler })
      ).rejects.toThrow("ModuleTransactionFailed")
    })

    it("does not use the other migration functions", async () => {
      for (const data of [
        migrateSingleton,
        migrateL2WithFallbackHandler,
        migrateL2Singleton,
      ] as const) {
        await expect(
          exec({ to: safeMigration150, data, operation: 1 })
        ).toBeForbidden(Status.FunctionNotAllowed)
      }
    })

    it("does not delegatecall another migration contract", async () => {
      await expect(
        exec({
          to: stranger,
          data: migrateWithFallbackHandler,
          operation: 1,
        })
      ).toBeForbidden(Status.TargetAddressNotAllowed)
    })

    it("delegatecalls migrateWithFallbackHandler() on SafeMigration 1.5.0", async () => {
      await expect(
        exec({
          to: safeMigration150,
          data: migrateWithFallbackHandler,
          operation: 1,
        })
      ).toBeAllowed()
    })
  })
})
