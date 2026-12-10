import { allow } from "zodiac-roles-sdk/kit"
import { WETH, wstETH } from "@/addresses/eth"
import { settlementGuardScope } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

/** Assets this role settles in (the `asset` pin), each with its own entry in settlementGuards. */
export const settlementAssets = [WETH, wstETH] as const

const where = "eth-alpha-fund-v2 APPROVER"

export default (parameters: Parameters) => {
  const guards = parameters.settlementGuards ?? []
  const budget = JSON.stringify(guards[0]?.callAllowance)
  // One allowance key backs every asset, so every entry must carry the same budget.
  if (guards.some((g) => JSON.stringify(g.callAllowance) !== budget))
    throw new Error(`${where}: settlementGuards disagree on callAllowance`)

  return settlementAssets.map((asset) => {
    const entry = guards.find(
      (g) => g.asset.toLowerCase() === asset.toLowerCase()
    )
    // S1 settlement guard (price band + call budget) per asset; throws if the entry is missing
    const guard = settlementGuardScope(entry, `${where} (${asset})`)
    // OIV Shares - approve/reject subscription and redemption requests settled in WETH, and
    // in wstETH once the Manager Safe adds it with updateAsset (Giel, Slack, Dec 2026)
    return guard.withCallBudget({
      ...allow.mainnet.oiv.shares.processRequests(
        undefined,
        undefined,
        guard.asset([asset]),
        guard.sharesPriceInAsset
      ),
      targetAddress: parameters.shares,
    })
  }) satisfies PermissionList
}
