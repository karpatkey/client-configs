import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { MORPHO } from "@/addresses/eth"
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
          [avatar.address],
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
})
