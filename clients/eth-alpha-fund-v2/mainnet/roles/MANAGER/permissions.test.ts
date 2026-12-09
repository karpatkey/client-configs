import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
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
})
