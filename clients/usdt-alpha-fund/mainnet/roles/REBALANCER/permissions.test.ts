import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import { USDC, USDT, morpho } from "@/addresses/eth"
import { aaveV4BluechipReserve, aaveV4MainReserve } from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Ethereum fork (FORK_RPC).

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const erc20 = () => kit.asMember.weth
const pool = () => kit.asMember.aaveV3.poolCoreV3
const main = () => kit.asMember.aaveV4.mainSpoke
const bluechip = () => kit.asMember.aaveV4.bluechipSpoke
const me = avatar.address
describe("usdt-alpha-fund mainnet REBALANCER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("approvals", () => {
    it("approves USDT (including a reset to 0) to the Pool and both Spokes only", async () => {
      for (const spender of [poolCoreV3, mainSpoke, bluechipSpoke]) {
        await expect(erc20().attach(USDT).approve(spender, 0n)).toBeAllowed()
        await expect(
          erc20().attach(USDT).approve(spender, parseUnits("1", 6))
        ).toBeAllowed()
      }
      await expect(
        erc20().attach(USDT).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(
        erc20().attach(USDC).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeForbidden()
    })
  })

  describe("Aave v3 Core USDT", () => {
    it("supplies and withdraws USDT for the avatar only", async () => {
      await expect(pool().supply(USDT, 1n, me, 0)).toBeAllowed()
      await expect(pool().supply(USDT, 1n, stranger, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().supply(USDC, 1n, me, 0)).toBeForbidden()
      await expect(pool().withdraw(USDT, 1n, me)).toBeAllowed()
      await expect(pool().withdraw(USDT, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().withdraw(USDC, 1n, me)).toBeForbidden()
    })

    it("never borrows, repays, toggles collateral or claims rewards", async () => {
      await expect(pool().borrow(USDT, 1n, 2, 0, me)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(pool().repay(USDT, 1n, 2, me)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        pool().setUserUseReserveAsCollateral(USDT, true)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        kit.asMember.aaveV3.incentivesV3.claimRewards([USDT], 1n, me, USDT)
      ).toBeForbidden()
    })
  })

  describe("Aave v4 USDT reserves", () => {
    it("supplies and withdraws Main Spoke reserve 8 for the avatar only", async () => {
      const r = aaveV4MainReserve.usdtCore
      await expect(main().supply(r, 1n, me)).toBeAllowed()
      await expect(main().withdraw(r, 1n, me)).toBeAllowed()
      await expect(main().supply(r, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(main().withdraw(r, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("supplies and withdraws Bluechip Spoke reserve 5 for the avatar only", async () => {
      const r = aaveV4BluechipReserve.usdtPrime
      await expect(bluechip().supply(r, 1n, me)).toBeAllowed()
      await expect(bluechip().withdraw(r, 1n, me)).toBeAllowed()
      await expect(bluechip().supply(r, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(bluechip().withdraw(r, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("forbids every other reserve id (Main 7 USDC, Main 9, Bluechip 4 USDC, Bluechip 10 USDT Core)", async () => {
      await expect(main().supply(7, 1n, me)).toBeForbidden()
      await expect(main().withdraw(7, 1n, me)).toBeForbidden()
      await expect(main().supply(9, 1n, me)).toBeForbidden()
      await expect(bluechip().supply(4, 1n, me)).toBeForbidden()
      await expect(bluechip().supply(10, 1n, me)).toBeForbidden()
      await expect(bluechip().withdraw(10, 1n, me)).toBeForbidden()
    })

    it("forbids borrowing, repaying and collateral toggles", async () => {
      await expect(
        main().borrow(aaveV4MainReserve.usdtCore, 1n, me)
      ).toBeForbidden()
      await expect(
        bluechip().setUsingAsCollateral(
          aaveV4BluechipReserve.usdtPrime,
          true,
          me
        )
      ).toBeForbidden()
    })
  })

  describe.each([
    ["KPK USDT Prime", morpho.kpkUsdtPrimeV2],
    ["KPK USDT Yield", morpho.kpkUsdtYield],
  ])("%s (Morpho VaultV2)", (_, address) => {
    const v = () => kit.asMember.morpho.vault.attach(address)

    it("approves, deposits, withdraws and redeems for the avatar only", async () => {
      await expect(erc20().attach(USDT).approve(address, 1n)).toBeAllowed()
      await expect(v().deposit(1n, me)).toBeAllowed()
      await expect(v().withdraw(1n, me, me)).toBeAllowed()
      await expect(v().redeem(1n, me, me)).toBeAllowed()
      await expect(v().deposit(1n, stranger)).toBeForbidden()
      await expect(v().withdraw(1n, stranger, me)).toBeForbidden()
      await expect(v().withdraw(1n, me, stranger)).toBeForbidden()
      await expect(v().redeem(1n, stranger, me)).toBeForbidden()
      await expect(v().redeem(1n, me, stranger)).toBeForbidden()
      await expect(v().mint(1n, me)).toBeForbidden()
    })
  })
})
