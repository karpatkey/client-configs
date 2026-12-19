import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { USDC, USDT, morpho } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { aaveV4MainReserve as main } from "../../addresses"
import { parameters as instance } from "../../instances/main_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Ethereum fork (FORK_RPC).

const stranger = "0x000000000000000000000000000000000000dEaD"
const pool = contracts.mainnet.aaveV3.poolCoreV3
const mainSpokeAddress = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const usdcCoreReserve = 7 // Main Spoke USDC, Core Hub

const erc20 = () => kit.asMember.weth
const poolV3 = () => kit.asMember.aaveV3.poolCoreV3
const spoke = () => kit.asMember.aaveV4.mainSpoke
const distributor = () => kit.asMember.merkl.angleDistributor
const vault = () => kit.asMember.morpho.vault.attach(morpho.kpkUsdtYield)

describe("usdt-alpha-fund mainnet MANAGER (Aave-only)", () => {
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

    it("does not supply another reserve or use another Spoke", async () => {
      await expect(
        spoke().supply(usdcCoreReserve, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        erc20().attach(USDT).approve(bluechipSpoke, 1n)
      ).toBeForbidden()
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

  describe("kpk USDT Yield (Morpho VaultV2) is not granted", () => {
    it("denies the approval and every vault entry point", async () => {
      await expect(
        erc20().attach(USDT).approve(morpho.kpkUsdtYield, 1n)
      ).toBeForbidden()
      await expect(vault().deposit(1n, avatar.address)).toBeForbidden()
      await expect(
        vault().withdraw(1n, avatar.address, avatar.address)
      ).toBeForbidden()
      await expect(
        vault().redeem(1n, avatar.address, avatar.address)
      ).toBeForbidden()
    })
  })
})
