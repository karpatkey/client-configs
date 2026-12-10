import { applyPermissions } from "@/test/helpers"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { USDC, WETH, weETH, wstETH } from "@/addresses/eth"
import { sharesPriceBand } from "../../addresses"
import { parameters } from "../../instances/manager_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Not the fund's shares contract
const stranger = "0x000000000000000000000000000000000000dEaD"

const shares = () => kit.asMember.oiv.shares.attach(parameters.shares)

const assets = [
  ["WETH", WETH, sharesPriceBand.weth],
  ["wstETH", wstETH, sharesPriceBand.wsteth],
] as const

describe("eth-alpha-fund-v2 mainnet APPROVER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("OIV Shares: processRequests per settlement asset, price inside the band", () => {
    for (const [name, asset, band] of assets) {
      it(`processes ${name} requests at a price inside the ${name} band`, async () => {
        await expect(
          shares().processRequests([], [], asset, band.min + 1n)
        ).toBeAllowed()
        await expect(
          shares().processRequests([], [], asset, (band.min + band.max) / 2n)
        ).toBeAllowed()
        await expect(
          shares().processRequests([], [], asset, band.max - 1n)
        ).toBeAllowed()
      })

      it(`does not process ${name} requests at or below the band's lower bound`, async () => {
        await expect(
          shares().processRequests([], [], asset, band.min)
        ).toBeForbidden(Status.OrViolation)
        await expect(shares().processRequests([], [], asset, 1n)).toBeForbidden(
          Status.OrViolation
        )
      })

      it(`does not process ${name} requests at or above the band's upper bound`, async () => {
        await expect(
          shares().processRequests([], [], asset, band.max)
        ).toBeForbidden(Status.OrViolation)
        await expect(
          shares().processRequests([], [], asset, band.max * 10n)
        ).toBeForbidden(Status.OrViolation)
      })
    }

    it("does not settle one asset inside the other asset's band", async () => {
      await expect(
        shares().processRequests([], [], wstETH, sharesPriceBand.weth.min + 1n)
      ).toBeForbidden()
      await expect(
        shares().processRequests([], [], WETH, sharesPriceBand.wsteth.max - 1n)
      ).toBeForbidden()
    })

    it("does not process requests settled in any other asset", async () => {
      const price = sharesPriceBand.weth.min + 1n
      await expect(
        shares().processRequests([], [], weETH, price)
      ).toBeForbidden()
      await expect(
        shares().processRequests([], [], USDC, price)
      ).toBeForbidden()
    })

    it("only calls the fund's shares contract", async () => {
      await expect(
        kit.asMember.oiv.shares
          .attach(stranger)
          .processRequests([], [], WETH, sharesPriceBand.weth.min + 1n)
      ).toBeForbidden()
    })
  })
})
