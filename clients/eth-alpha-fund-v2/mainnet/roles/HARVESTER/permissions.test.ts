import { applyPermissions } from "@/test/helpers"
import kit from "@/test/kit"
import { MORPHO, WETH, YB } from "@/addresses/eth"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

const stranger = "0x000000000000000000000000000000000000dEaD"

describe("eth-alpha-fund-v2 mainnet HARVESTER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Merkl", () => {
    it("claims rewards for the avatar", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [parameters.avatar],
          [MORPHO],
          [1n],
          [[]]
        )
      ).toBeAllowed()
    })

    it("cannot claim for a third party", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [stranger],
          [MORPHO],
          [1n],
          [[]]
        )
      ).toBeForbidden()
    })
  })

  describe("YieldBasis yb-WETH gauge", () => {
    const gauge = () => kit.asMember.yieldBasis.ybWethGauge

    it("claims YB to the avatar", async () => {
      await expect(
        gauge()["claim(address,address)"](YB, parameters.avatar)
      ).toBeAllowed()
    })

    it("does not claim to a stranger, claim another token, stake or unstake", async () => {
      await expect(
        gauge()["claim(address,address)"](YB, stranger)
      ).toBeForbidden()
      await expect(
        gauge()["claim(address,address)"](WETH, parameters.avatar)
      ).toBeForbidden()
      await expect(gauge().deposit(1n, parameters.avatar)).toBeForbidden()
      await expect(
        gauge().withdraw(1n, parameters.avatar, parameters.avatar)
      ).toBeForbidden()
    })
  })
})
