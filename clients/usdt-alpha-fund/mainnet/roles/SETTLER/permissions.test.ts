import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import { USDC, USDT, morpho } from "@/addresses/eth"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Ethereum fork (FORK_RPC).

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const erc20 = () => kit.asMember.weth
const pool = () => kit.asMember.aaveV3.poolCoreV3

describe("usdt-alpha-fund mainnet SETTLER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v3 Core: USDT for subscriptions and redemptions", () => {
    it("approves USDT to the Pool, not to a stranger, and no other token", async () => {
      await expect(
        erc20().attach(USDT).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDT).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(
        erc20().attach(USDC).approve(poolCoreV3, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("supplies USDT for the avatar only", async () => {
      await expect(pool().supply(USDT, 1n, avatar.address, 0)).toBeAllowed()
      await expect(pool().supply(USDT, 1n, stranger, 0)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().supply(USDC, 1n, avatar.address, 0)).toBeForbidden()
    })

    it("withdraws USDT to the avatar only", async () => {
      await expect(pool().withdraw(USDT, 1n, avatar.address)).toBeAllowed()
      await expect(pool().withdraw(USDT, 1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(pool().withdraw(USDC, 1n, avatar.address)).toBeForbidden()
    })

    it("never borrows, repays, toggles collateral or claims rewards", async () => {
      await expect(pool().borrow(USDT, 1n, 2, 0, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(pool().repay(USDT, 1n, 2, avatar.address)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        pool().setUserUseReserveAsCollateral(USDT, true)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        kit.asMember.aaveV3.incentivesV3.claimRewards(
          [USDT],
          1n,
          avatar.address,
          USDT
        )
      ).toBeForbidden()
    })
  })

  describe("nothing else", () => {
    it("does not reach kpk USDT Yield", async () => {
      await expect(
        kit.asMember.morpho.vault
          .attach(morpho.kpkUsdtYield)
          .deposit(1n, avatar.address)
      ).toBeForbidden()
    })
  })
})
