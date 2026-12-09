import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { USDC, WETH, weETH, wstETH } from "@/addresses/eth"
import { parameters } from "../../instances/main_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const erc20 = () => kit.asMember.weth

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
})
