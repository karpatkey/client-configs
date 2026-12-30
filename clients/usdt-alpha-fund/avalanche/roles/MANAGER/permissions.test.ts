import { Interface, id, keccak256, toUtf8Bytes } from "ethers"
import { applyPermissions, execThroughRole } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { USAT, USDC, USDT } from "@/addresses/avax"
import { USDC as USDC_ETH, USDT as USDT_ETH } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { aaveV4MainReserve as main } from "../../addresses"
import { parameters } from "../../instances/main_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Avalanche fork (FORK_RPC).

const stranger = "0x000000000000000000000000000000000000dEaD"
const kyberRouter = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5"
const forexSpoke = "0x6a37776B5E026dBdF043b4F933c323C84DD1B514"
const usdcCoreReserve = 2 // Main Spoke USDC
const usatCoreReserve = 6 // Main Spoke USAT
const relayer = contracts.avalanche.cowSwap.gpv2VaultRelayer
const poolV3Address = contracts.avalanche.aaveV3.poolV3
const mainSpokeAddress = contracts.avalanche.aaveV4.mainSpoke

const erc20 = () => kit.asMember.weth
const poolV3 = () => kit.asMember.aaveV3.poolCoreV3.attach(poolV3Address)
const spoke = () => kit.asMember.aaveV4.mainSpoke.attach(mainSpokeAddress)

const cowOrder = (
  sellToken: string,
  buyToken: string,
  receiver: string = avatar.address,
  buyTokenBalance = id("erc20")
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
      buyTokenBalance,
      appData: keccak256(toUtf8Bytes("TEST")),
    },
    30 * 60,
    0
  )

describe("usdt-alpha-fund avalanche MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v3: USDt only", () => {
    it("approves, supplies and withdraws USDt for the avatar", async () => {
      await expect(
        erc20().attach(USDT).approve(poolV3Address, 1n)
      ).toBeAllowed()
      await expect(poolV3().supply(USDT, 1n, avatar.address, 0)).toBeAllowed()
      await expect(poolV3().withdraw(USDT, 1n, avatar.address)).toBeAllowed()
    })

    it("does not act for a stranger", async () => {
      await expect(poolV3().supply(USDT, 1n, stranger, 0)).toBeForbidden()
      await expect(poolV3().withdraw(USDT, 1n, stranger)).toBeForbidden()
    })

    it("does not borrow, toggle collateral or touch another asset", async () => {
      await expect(
        poolV3().borrow(USDT, 1n, 2, 0, avatar.address)
      ).toBeForbidden()
      await expect(
        poolV3().setUserUseReserveAsCollateral(USDT, true)
      ).toBeForbidden()
      for (const token of [USAT, USDC]) {
        await expect(
          poolV3().supply(token, 1n, avatar.address, 0)
        ).toBeForbidden()
        await expect(
          erc20().attach(token).approve(poolV3Address, 1n)
        ).toBeForbidden()
      }
    })
  })

  describe("Aave v4 Main Spoke: USDt reserve only", () => {
    it("approves, supplies and withdraws USDt for the avatar", async () => {
      await expect(
        erc20().attach(USDT).approve(mainSpokeAddress, 1n)
      ).toBeAllowed()
      await expect(
        spoke().supply(main.usdtCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(main.usdtCore, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("does not act for a stranger", async () => {
      await expect(spoke().supply(main.usdtCore, 1n, stranger)).toBeForbidden()
      await expect(
        spoke().withdraw(main.usdtCore, 1n, stranger)
      ).toBeForbidden()
    })

    it("does not borrow USDt or toggle collateral", async () => {
      await expect(
        spoke().borrow(main.usdtCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        spoke().setUsingAsCollateral(main.usdtCore, true, avatar.address)
      ).toBeForbidden()
    })

    it("does not supply another reserve or use another Spoke", async () => {
      for (const reserve of [usdcCoreReserve, usatCoreReserve]) {
        await expect(
          spoke().supply(reserve, 1n, avatar.address)
        ).toBeForbidden()
      }
      await expect(erc20().attach(USDT).approve(forexSpoke, 1n)).toBeForbidden()
      await expect(
        kit.asMember.aaveV4.mainSpoke
          .attach(forexSpoke)
          .supply(2, 1n, avatar.address)
      ).toBeForbidden()
    })
  })

  describe("CowSwap: sell USAT for USDt only", () => {
    it("approves USAT to the vault relayer and presigns USAT -> USDt", async () => {
      await expect(erc20().attach(USAT).approve(relayer, 1n)).toBeAllowed()
      await expect(cowOrder(USAT, USDT)).toBeAllowed()
    })

    it("does not swap another pair, pay a stranger or pay into a Balancer internal balance", async () => {
      await expect(cowOrder(USAT, USDC)).toBeForbidden()
      await expect(cowOrder(USDT, USAT)).toBeForbidden()
      await expect(cowOrder(USAT, USDT, stranger)).toBeForbidden()
      await expect(
        cowOrder(USAT, USDT, avatar.address, id("internal"))
      ).toBeForbidden()
    })

    it("does not approve USAT or USDt to KyberSwap", async () => {
      for (const token of [USAT, USDT]) {
        await expect(
          erc20().attach(token).approve(kyberRouter, 1n)
        ).toBeForbidden()
      }
    })
  })

  describe("Across: bridge USDt to Ethereum only", () => {
    const spokePool = contracts.avalanche.across.spokePool
    const iface = new Interface(
      require("../../../../../eth-sdk/abis/avalanche/across/spokePool.json")
    )
    const b32 = (a: string) => "0x" + a.slice(2).padStart(64, "0")
    // The role pins depositor and recipient to the avatar parameter (the real Portfolio Safe)
    const safe = parameters.avatar
    // integrator tag suffix Across appends after the ABI-encoded args (delimiter 0x1dc0de + id)
    const tag = "1dc0de0001"
    const now = Math.floor(Date.now() / 1000)
    const deposit = (o: Partial<Record<string, any>> = {}, suffix = tag) => {
      const a = {
        depositor: b32(safe),
        recipient: b32(safe),
        inputToken: b32(USDT),
        outputToken: b32(USDT_ETH),
        inputAmount: 1_000_000n,
        outputAmount: 990_000n,
        destinationChainId: 1n,
        exclusiveRelayer: b32("0x0000000000000000000000000000000000000000"),
        quoteTimestamp: now,
        fillDeadline: now + 6 * 3600,
        exclusivityParameter: 0,
        message: "0x",
        ...o,
      }
      const data = iface.encodeFunctionData("deposit", [
        a.depositor,
        a.recipient,
        a.inputToken,
        a.outputToken,
        a.inputAmount,
        a.outputAmount,
        a.destinationChainId,
        a.exclusiveRelayer,
        a.quoteTimestamp,
        a.fillDeadline,
        a.exclusivityParameter,
        a.message,
      ]) as `0x${string}`
      return (data + suffix) as `0x${string}`
    }
    const send = (data: `0x${string}`) =>
      execThroughRole({ to: spokePool, data })
    // Raw calldata goes through `execThroughRole`, whose ABI does not know the Roles custom
    // errors, so `toBeForbidden` cannot decode the revert. Assert the Roles `ConditionViolation`
    // selector (0xd0a9bf58) on the revert data instead: any other revert fails the test.
    const CONDITION_VIOLATION = "0xd0a9bf58"
    const denied = async (data: `0x${string}`) => {
      let revertData: string | undefined
      try {
        await send(data)
      } catch (e: any) {
        revertData = e?.data ?? e?.info?.error?.data
      }
      expect(revertData?.slice(0, 10)).toBe(CONDITION_VIOLATION)
    }

    it("approves USDt to the SpokePool only", async () => {
      await expect(erc20().attach(USDT).approve(spokePool, 1n)).toBeAllowed()
      await expect(erc20().attach(USDC).approve(spokePool, 1n)).toBeForbidden()
      await expect(erc20().attach(USAT).approve(spokePool, 1n)).toBeForbidden()
      await expect(erc20().attach(USDT).approve(stranger, 1n)).toBeForbidden()
    })

    it("allows the pinned deposit, with and without the integrator tag suffix", async () => {
      await expect(send(deposit())).toBeAllowed()
      await expect(send(deposit({}, ""))).toBeAllowed()
      // no cap on the amount, exclusivity and relayer are free
      await expect(
        send(deposit({ inputAmount: 10n ** 15n, exclusivityParameter: 30 }))
      ).toBeAllowed()
    })

    it("denies another destination chain, recipient, depositor or token", async () => {
      await denied(deposit({ destinationChainId: 8453n }))
      await denied(deposit({ destinationChainId: 43114n }))
      await denied(deposit({ recipient: b32(stranger) }))
      await denied(deposit({ depositor: b32(stranger) }))
      await denied(deposit({ inputToken: b32(USDC) }))
      await denied(deposit({ inputToken: b32(USAT) }))
      await denied(deposit({ outputToken: b32(USDC_ETH) }))
      await denied(deposit({ outputToken: b32(USDT) }))
    })

    it("denies a non-empty message, depositV3 and every claim", async () => {
      await denied(deposit({ message: "0x1234" }))
      const v3 = new Interface([
        "function depositV3(address,address,address,address,uint256,uint256,uint256,address,uint32,uint32,uint32,bytes)",
      ]).encodeFunctionData("depositV3", [
        safe,
        safe,
        USDT,
        USDT_ETH,
        1n,
        1n,
        1n,
        "0x0000000000000000000000000000000000000000",
        now,
        now + 3600,
        0,
        "0x",
      ]) as `0x${string}`
      await denied(v3)
      const claim = iface.encodeFunctionData("claimRelayerRefund", [
        b32(USDT),
        b32(safe),
      ]) as `0x${string}`
      await denied(claim)
    })
  })

  describe("Merkl", () => {
    it("claims for the avatar only", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [parameters.avatar],
          [USAT],
          [1n],
          [[]]
        )
      ).toBeAllowed()
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [stranger],
          [USAT],
          [1n],
          [[]]
        )
      ).toBeForbidden()
    })
  })
})
