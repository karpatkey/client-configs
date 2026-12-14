import { Contract } from "ethers"
import { applyPermissions } from "@/test/helpers"
import kit from "@/test/kit"
import { getProvider } from "@/test/provider"
import { getRolesMod } from "@/test/rolesMod"
import { Status } from "@/test/types"
import {
  SETTLEMENT_GUARD_ALLOWANCE_KEY,
  SettlementGuard,
  TODO_OPS,
} from "@/helpers"
import { WETH } from "@/addresses/eth"
// main_prod: same `shares` as manager_prod, and only `shares` is used by the policy; the bands
// and budget below are test fixtures.
import { parameters } from "../../instances/main_prod"
import * as managerProd from "../../instances/manager_prod"
import allowedCalls, { settlementAssets } from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Test fixtures only, never recommendations: each asset's band is [last settled price, +1] on
// the fork, and the budget is the smallest one that lets a single call through.
const FIXTURE_PERIOD = 365 * 24 * 60 * 60

const sharesView = () =>
  new Contract(
    parameters.shares,
    ["function getLastSettledPrice(address) view returns (uint256)"],
    getProvider()
  )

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

const settle = (asset: string, price: bigint) =>
  kit.asMember.oiv.shares
    .attach(parameters.shares)
    .processRequests([], [], asset, price)

type Guard = { asset: `0x${string}` } & SettlementGuard

describe("usd-alpha-fund REQUESTS - OIV settlement guard per asset", () => {
  const bands = new Map<string, { min: bigint; max: bigint }>()
  const band = (asset: string) => bands.get(asset.toLowerCase())!
  let guards: Guard[] = []

  beforeAll(async () => {
    const shares = sharesView()
    for (const asset of settlementAssets) {
      const p: bigint = await shares.getFunction("getLastSettledPrice")(asset)
      bands.set(asset.toLowerCase(), { min: p, max: p + 1n })
    }
    guards = settlementAssets.map((asset) => ({
      asset,
      sharesPriceMin: band(asset).min.toString(),
      sharesPriceMax: band(asset).max.toString(),
      callAllowance: {
        balance: 1,
        maxRefill: 1,
        refill: 1,
        periodSeconds: FIXTURE_PERIOD,
      },
    }))
    await applyPermissions(
      { allowedActions, allowedCalls },
      { ...parameters, settlementGuards: guards }
    )
    await setBudget(1)
  })

  it("allows every pinned asset at both edges of its own band (inclusive)", async () => {
    for (const asset of settlementAssets) {
      await expect(settle(asset, band(asset).min)).toBeAllowed()
      await expect(settle(asset, band(asset).max)).toBeAllowed()
    }
  })

  it("forbids a price below the asset's sharesPriceMin", async () => {
    for (const asset of settlementAssets)
      await expect(settle(asset, band(asset).min - 1n)).toBeForbidden(
        Status.OrViolation
      )
  })

  it("forbids a price above the asset's sharesPriceMax", async () => {
    for (const asset of settlementAssets)
      await expect(settle(asset, band(asset).max + 1n)).toBeForbidden(
        Status.OrViolation
      )
  })

  it("does not settle one asset inside the other asset's band", async () => {
    const [usdc, usdt] = settlementAssets
    await expect(settle(usdt, band(usdc).min)).toBeForbidden(Status.OrViolation)
    await expect(settle(usdc, band(usdt).min)).toBeForbidden(Status.OrViolation)
  })

  it("forbids an asset outside the pin", async () => {
    await expect(settle(WETH, band(settlementAssets[0]).min)).toBeForbidden()
  })

  it("forbids any call when the call budget is empty", async () => {
    await setBudget(0)
    for (const asset of settlementAssets)
      await expect(settle(asset, band(asset).min)).toBeForbidden()
    await setBudget(1)
  })

  describe("config validation", () => {
    const withGuard = (g: unknown) => () =>
      allowedCalls({
        ...parameters,
        settlementGuards: [g as Guard, ...guards.slice(1)],
      })
    const first = () => guards[0]!
    const withBudget = (callAllowance: unknown) => () =>
      allowedCalls({
        ...parameters,
        settlementGuards: guards.map((g) => ({ ...g, callAllowance }) as Guard),
      })

    it("throws when settlementGuards is missing", () => {
      expect(() => allowedCalls({ ...parameters })).toThrow(/missing/)
    })

    it("throws when an asset has no entry", () => {
      expect(() =>
        allowedCalls({ ...parameters, settlementGuards: guards.slice(0, 1) })
      ).toThrow(/missing/)
    })

    it("throws when the entries disagree on the call budget", () => {
      expect(
        withGuard({
          ...first(),
          callAllowance: { ...first().callAllowance, refill: 9 },
        })
      ).toThrow(/disagree/)
    })

    it("throws while a value is still TODO_OPS", () => {
      expect(withGuard({ ...first(), sharesPriceMin: TODO_OPS })).toThrow(
        /TODO_OPS/
      )
      expect(
        withBudget({ ...first().callAllowance, refill: TODO_OPS })
      ).toThrow(/TODO_OPS/)
    })

    it("throws when the band is empty or inverted", () => {
      const g = first()
      expect(withGuard({ ...g, sharesPriceMax: g.sharesPriceMin })).toThrow(
        /lower/
      )
      expect(
        withGuard({
          ...g,
          sharesPriceMin: g.sharesPriceMax,
          sharesPriceMax: g.sharesPriceMin,
        })
      ).toThrow(/lower/)
    })

    it("throws on a price that is not a positive integer string", () => {
      const g = first()
      expect(withGuard({ ...g, sharesPriceMin: "1.5" })).toThrow(/integer/)
      expect(
        withGuard({ ...g, sharesPriceMax: Number(g.sharesPriceMax) })
      ).toThrow(/integer/)
    })
    it("throws on an unlimited (0) or incomplete call budget", () => {
      expect(withBudget({ ...first().callAllowance, maxRefill: 0 })).toThrow(
        /maxRefill/
      )
      expect(withBudget(undefined)).toThrow(/callAllowance/)
    })
  })
})

describe("usd-alpha-fund manager_prod instance", () => {
  // The guard only protects settlement if it is applied to the modifier the Manager Safe uses.
  it("targets the Roles modifier enabled on the Manager Safe, owned by it", async () => {
    const provider = getProvider()
    const { avatar } = managerProd.parameters
    const safe = new Contract(
      avatar,
      ["function isModuleEnabled(address) view returns (bool)"],
      provider
    )
    const mod = new Contract(
      managerProd.rolesMod,
      ["function owner() view returns (address)"],
      provider
    )
    expect(
      await safe.getFunction("isModuleEnabled")(managerProd.rolesMod)
    ).toBe(true)
    expect((await mod.getFunction("owner")()).toLowerCase()).toBe(
      avatar.toLowerCase()
    )
  })
})
