import { Interface } from "ethers"
import { applyPermissions, execThroughRole } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { USDT as USDT_AVAX } from "@/addresses/avax"
import { USDC, USDT, morpho } from "@/addresses/eth"
import { contracts } from "@/contracts"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
} from "../../addresses"
import { parameters as instance } from "../../instances/main_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Ethereum fork (FORK_RPC).

const stranger = "0x000000000000000000000000000000000000dEaD"
const pool = contracts.mainnet.aaveV3.poolCoreV3
const mainSpokeAddress = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const goldSpoke = contracts.mainnet.aaveV4.goldSpoke
const usdcCoreReserve = 7 // Main Spoke USDC, Core Hub
const usdtCoreOnBluechip = 10 // Bluechip Spoke USDT on the Core Hub (addCap 0): not granted
const spUsdt = contracts.mainnet.spark.spUsdt

const erc20 = () => kit.asMember.weth
const poolV3 = () => kit.asMember.aaveV3.poolCoreV3
const spoke = () => kit.asMember.aaveV4.mainSpoke
const bluechip_ = () => kit.asMember.aaveV4.bluechipSpoke
const distributor = () => kit.asMember.merkl.angleDistributor
const savings = () => kit.asMember.morpho.vault.attach(spUsdt)

describe("usdt-alpha-fund mainnet MANAGER (Aave v3 + v4 Core/Prime + Spark spUSDT + Morpho USDT vaults + Merkl)", () => {
  beforeAll(async () => {
    // The role pins `users` to the avatar parameter; the test avatar is a local wallet
    await applyPermissions(
      { allowedActions, allowedCalls },
      { ...instance, avatar: avatar.address }
    )
  })

  describe("Aave v3 Core: USDT only", () => {
    it("approves, supplies and withdraws USDT for the avatar", async () => {
      await expect(erc20().attach(USDT).approve(pool, 1n)).toBeAllowed()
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
      await expect(poolV3().supply(USDC, 1n, avatar.address, 0)).toBeForbidden()
      await expect(erc20().attach(USDC).approve(pool, 1n)).toBeForbidden()
    })
  })

  describe("Aave v4 Main Spoke: USDT Core reserve only", () => {
    it("approves, supplies and withdraws USDT for the avatar", async () => {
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

    it("does not borrow USDT or toggle collateral", async () => {
      await expect(
        spoke().borrow(main.usdtCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        spoke().setUsingAsCollateral(main.usdtCore, true, avatar.address)
      ).toBeForbidden()
    })

    it("does not supply another reserve or use a non-granted Spoke", async () => {
      await expect(
        spoke().supply(usdcCoreReserve, 1n, avatar.address)
      ).toBeForbidden()
      await expect(erc20().attach(USDT).approve(goldSpoke, 1n)).toBeForbidden()
    })
  })

  describe("Aave v4 Bluechip Spoke: USDT Prime Hub reserve only", () => {
    it("approves, supplies and withdraws USDT for the avatar", async () => {
      await expect(
        erc20().attach(USDT).approve(bluechipSpoke, 1n)
      ).toBeAllowed()
      await expect(
        bluechip_().supply(bluechip.usdtPrime, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        bluechip_().withdraw(bluechip.usdtPrime, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("does not act for a stranger", async () => {
      await expect(
        bluechip_().supply(bluechip.usdtPrime, 1n, stranger)
      ).toBeForbidden()
      await expect(
        bluechip_().withdraw(bluechip.usdtPrime, 1n, stranger)
      ).toBeForbidden()
    })

    it("does not borrow, toggle collateral or touch another reserve", async () => {
      await expect(
        bluechip_().borrow(bluechip.usdtPrime, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        bluechip_().setUsingAsCollateral(
          bluechip.usdtPrime,
          true,
          avatar.address
        )
      ).toBeForbidden()
      // USDT on the Core Hub through the Bluechip Spoke, and USDC on the Prime Hub
      await expect(
        bluechip_().supply(usdtCoreOnBluechip, 1n, avatar.address)
      ).toBeForbidden()
      await expect(bluechip_().supply(4, 1n, avatar.address)).toBeForbidden()
    })
  })

  describe("Spark Savings USDT (spUSDT)", () => {
    it("approves, deposits, mints, withdraws and redeems for the avatar", async () => {
      await expect(erc20().attach(USDT).approve(spUsdt, 1n)).toBeAllowed()
      await expect(savings().deposit(1n, avatar.address)).toBeAllowed()
      await expect(savings().mint(1n, avatar.address)).toBeAllowed()
      await expect(
        savings().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        savings().redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("does not send shares or assets to / from a stranger", async () => {
      await expect(savings().deposit(1n, stranger)).toBeForbidden()
      await expect(savings().mint(1n, stranger)).toBeForbidden()
      await expect(
        savings().withdraw(1n, stranger, avatar.address)
      ).toBeForbidden()
      await expect(
        savings().withdraw(1n, avatar.address, stranger)
      ).toBeForbidden()
      await expect(
        savings().redeem(1n, stranger, avatar.address)
      ).toBeForbidden()
      await expect(
        savings().redeem(1n, avatar.address, stranger)
      ).toBeForbidden()
    })

    it("does not approve another asset", async () => {
      await expect(erc20().attach(USDC).approve(spUsdt, 1n)).toBeForbidden()
    })
  })

  describe("Merkl", () => {
    it("claims for the avatar only", async () => {
      await expect(
        distributor().claim([avatar.address], [USDT], [1n], [[]])
      ).toBeAllowed()
      await expect(
        distributor().claim([stranger], [USDT], [1n], [[]])
      ).toBeForbidden()
    })
  })

  describe("Across bridge: USDT to Avalanche only", () => {
    const spokePool = contracts.mainnet.across.spokePoolV2
    const iface = new Interface(
      require("../../../../../eth-sdk/abis/mainnet/across/spokePoolV2.json")
    )
    const b32 = (a: string) => "0x" + a.slice(2).padStart(64, "0")
    // integrator tag suffix Across appends after the ABI-encoded args (delimiter 0x1dc0de + id)
    const tag = "1dc0de0001"
    const now = Math.floor(Date.now() / 1000)
    const deposit = (o: Partial<Record<string, any>> = {}, suffix = tag) => {
      const a = {
        depositor: b32(avatar.address),
        recipient: b32(avatar.address),
        inputToken: b32(USDT),
        outputToken: b32(USDT_AVAX),
        inputAmount: 1_000_000n,
        outputAmount: 990_000n,
        destinationChainId: 43114n,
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
    // Raw calldata (with the tag suffix) is not decoded by toBeForbidden: check for the Roles
    // ConditionViolation custom error (0xd0a9bf58) directly.
    const denied = async (data: `0x${string}`) => {
      let err: any
      try {
        await send(data)
      } catch (e) {
        err = e
      }
      expect(err).toBeDefined()
      expect(String(err.data ?? err.info?.error?.data)).toMatch(/^0xd0a9bf58/)
    }

    it("approves USDT to the SpokePool only", async () => {
      await expect(erc20().attach(USDT).approve(spokePool, 1n)).toBeAllowed()
      await expect(erc20().attach(USDC).approve(spokePool, 1n)).toBeForbidden()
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
      await denied(deposit({ destinationChainId: 1n }))
      await denied(deposit({ recipient: b32(stranger) }))
      await denied(deposit({ depositor: b32(stranger) }))
      await denied(deposit({ inputToken: b32(USDC) }))
      await denied(deposit({ outputToken: b32(USDC) }))
      await denied(deposit({ outputToken: b32(USDT) }))
    })

    it("denies a non-empty message and the other entry points", async () => {
      await denied(deposit({ message: "0x1234" }))
      const v3 = new Interface([
        "function depositV3(address,address,address,address,uint256,uint256,uint256,address,uint32,uint32,uint32,bytes)",
      ]).encodeFunctionData("depositV3", [
        avatar.address,
        avatar.address,
        USDT,
        USDT_AVAX,
        1n,
        1n,
        43114n,
        "0x0000000000000000000000000000000000000000",
        now,
        now + 3600,
        0,
        "0x",
      ]) as `0x${string}`
      await denied(v3)
      const claim = iface.encodeFunctionData("claimRelayerRefund", [
        b32(USDT),
        b32(avatar.address),
      ]) as `0x${string}`
      await denied(claim)
    })
  })

  describe.each([
    ["KPK USDT Prime", morpho.kpkUsdtPrimeV2],
    ["KPK USDT Yield", morpho.kpkUsdtYield],
  ])("%s (Morpho VaultV2)", (_, address) => {
    const v = () => kit.asMember.morpho.vault.attach(address)

    it("approves, deposits, withdraws and redeems for the avatar", async () => {
      await expect(erc20().attach(USDT).approve(address, 1n)).toBeAllowed()
      await expect(v().deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        v().withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(v().redeem(1n, avatar.address, avatar.address)).toBeAllowed()
    })

    it("does not send shares or assets to / from a stranger", async () => {
      await expect(v().deposit(1n, stranger)).toBeForbidden()
      await expect(v().withdraw(1n, stranger, avatar.address)).toBeForbidden()
      await expect(v().withdraw(1n, avatar.address, stranger)).toBeForbidden()
      await expect(v().redeem(1n, stranger, avatar.address)).toBeForbidden()
      await expect(v().redeem(1n, avatar.address, stranger)).toBeForbidden()
    })

    it("does not mint, transfer shares or approve another asset", async () => {
      await expect(v().mint(1n, avatar.address)).toBeForbidden()
      await expect(
        erc20().attach(address).transfer(stranger, 1n)
      ).toBeForbidden()
      await expect(erc20().attach(USDC).approve(address, 1n)).toBeForbidden()
    })
  })

  describe("Another Morpho vault is not granted", () => {
    it("denies the approval and the deposit", async () => {
      const other = morpho.kpkUsdtPrimeV1
      await expect(erc20().attach(USDT).approve(other, 1n)).toBeForbidden()
      await expect(
        kit.asMember.morpho.vault.attach(other).deposit(1n, avatar.address)
      ).toBeForbidden()
    })
  })
})
