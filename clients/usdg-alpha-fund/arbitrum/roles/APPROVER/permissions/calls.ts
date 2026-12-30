import { allow } from "zodiac-roles-sdk/kit"
import { USDG } from "@/addresses/arb1"
import { settlementGuardScope } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

/** Assets this role settles in (the `asset` pin). */
export const settlementAssets = [USDG] as const

export default (parameters: Parameters) => {
  // OIV settlement guard: price band + call budget, values from the instance parameters
  const guard = settlementGuardScope(
    parameters.settlementGuard,
    "usdg-alpha-fund APPROVER"
  )
  return [
    // OIV Shares - Approve/reject subscription and redemption requests settled in USDG
    guard.withCallBudget({
      ...allow.arbitrumOne.oiv.shares.processRequests(
        undefined,
        undefined,
        guard.asset(settlementAssets),
        guard.sharesPriceInAsset
      ),
      targetAddress: parameters.shares!,
    }),
  ] satisfies PermissionList
}
