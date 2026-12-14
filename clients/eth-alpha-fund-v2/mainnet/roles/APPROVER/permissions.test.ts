import { applyPermissions } from "@/test/helpers"
import kit from "@/test/kit"
import { getRolesMod } from "@/test/rolesMod"
import { Status } from "@/test/types"
import { SETTLEMENT_GUARD_ALLOWANCE_KEY } from "@/helpers"
import { USDC, WETH, weETH, wstETH } from "@/addresses/eth"
import { parameters } from "../../instances/manager_prod"
import allowedCalls, { settlementAssets } from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Not the fund's shares contract
const stranger = "0x000000000000000000000000000000000000dEaD"

// Test fixture only: the budget is set on the test Roles mod so a single call goes through.
const FIXTURE_PERIOD = 365 * 24 * 60 * 60

const setBudget = async (balance: number) => {
  const tx = await (
    await getRolesMod()
  ).setAllowance(
    SETTLEMENT_GUARD_ALLOWANCE_KEY,
    balance,
    1,
    1,
    FIXTURE_PERIOD,
    0
  )
  await tx.wait()
}

const settle = (asset: string, price: bigint, shares = parameters.shares) =>
  kit.asMember.oiv.shares.attach(shares).processRequests([], [], asset, price)

type Guard = NonNullable<typeof parameters.settlementGuards>[number]
const guards = parameters.settlementGuards!
const [wethGuard, wstethGuard] = guards as [Guard, Guard]
const band = (asset: string) => {
  const g = guards.find((x) => x.asset.toLowerCase() === asset.toLowerCase())!
  return { min: BigInt(g.sharesPriceMin), max: BigInt(g.sharesPriceMax) }
}

describe("eth-alpha-fund-v2 mainnet APPROVER - S1 settlement guard per asset", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
    await setBudget(1)
  })

  it("pins WETH and wstETH, each with its own band", () => {
    expect(settlementAssets).toEqual([WETH, wstETH])
    expect(band(WETH).min).toBeGreaterThan(band(wstETH).max)
  })

  for (const [name, asset] of [
    ["WETH", WETH],
    ["wstETH", wstETH],
  ] as const) {
    it(`allows ${name} at both band edges and inside (inclusive)`, async () => {
      const { min, max } = band(asset)
      await expect(settle(asset, min)).toBeAllowed()
      await expect(settle(asset, (min + max) / 2n)).toBeAllowed()
      await expect(settle(asset, max)).toBeAllowed()
    })

    it(`forbids ${name} below sharesPriceMin`, async () => {
      const { min } = band(asset)
      await expect(settle(asset, min - 1n)).toBeForbidden(Status.OrViolation)
      await expect(settle(asset, 1n)).toBeForbidden(Status.OrViolation)
    })

    it(`forbids ${name} above sharesPriceMax`, async () => {
      const { max } = band(asset)
      await expect(settle(asset, max + 1n)).toBeForbidden(Status.OrViolation)
      await expect(settle(asset, max * 10n)).toBeForbidden(Status.OrViolation)
    })
  }

  it("does not settle one asset inside the other asset's band", async () => {
    await expect(settle(wstETH, band(WETH).min)).toBeForbidden(
      Status.OrViolation
    )
    await expect(settle(WETH, band(wstETH).max)).toBeForbidden(
      Status.OrViolation
    )
  })

  it("forbids an asset outside the pin", async () => {
    await expect(settle(weETH, band(WETH).min)).toBeForbidden()
    await expect(settle(USDC, band(WETH).min)).toBeForbidden()
  })

  it("only calls the fund's shares contract", async () => {
    await expect(settle(WETH, band(WETH).min, stranger)).toBeForbidden(
      Status.TargetAddressNotAllowed
    )
  })

  it("forbids any call when the call budget is empty", async () => {
    await setBudget(0)
    for (const asset of [WETH, wstETH])
      await expect(settle(asset, band(asset).min)).toBeForbidden()
    await setBudget(1)
  })

  describe("config validation", () => {
    it("throws when settlementGuards is missing", () => {
      expect(() =>
        allowedCalls({ ...parameters, settlementGuards: undefined })
      ).toThrow(/missing/)
    })

    it("throws when an asset has no entry", () => {
      expect(() =>
        allowedCalls({ ...parameters, settlementGuards: guards.slice(0, 1) })
      ).toThrow(/missing/)
    })

    it("throws when the entries disagree on the call budget", () => {
      const [weth, wsteth] = [wethGuard, wstethGuard]
      expect(() =>
        allowedCalls({
          ...parameters,
          settlementGuards: [
            weth,
            {
              ...wsteth,
              callAllowance: { ...wsteth.callAllowance, refill: 9 },
            },
          ],
        })
      ).toThrow(/callAllowance/)
    })

    it("throws on an inverted band", () => {
      const [weth, wsteth] = [wethGuard, wstethGuard]
      expect(() =>
        allowedCalls({
          ...parameters,
          settlementGuards: [
            {
              ...weth,
              sharesPriceMin: weth.sharesPriceMax,
              sharesPriceMax: weth.sharesPriceMin,
            },
            wsteth,
          ],
        })
      ).toThrow(/lower than/)
    })
  })
})
