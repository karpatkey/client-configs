import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { WETH, wstETH } from "@/addresses/eth"
import { PermissionList } from "@/types"
import { sharesPriceBand } from "../../../addresses"
import { Parameters } from "../../../parameters"

// One entry per settlement asset: the asset is pinned and the settlement price is bounded to
// that asset's band (addresses.ts), so no single call can settle far from NAV.
const processRequestsIn = (
  parameters: Parameters,
  asset: `0x${string}`,
  band: { min: bigint; max: bigint }
) => ({
  ...allow.mainnet.oiv.shares.processRequests(
    undefined,
    undefined,
    asset,
    c.and(c.gt(band.min), c.lt(band.max))
  ),
  targetAddress: parameters.shares,
})

export default (parameters: Parameters) =>
  [
    // OIV Shares - approve/reject subscription and redemption requests settled in WETH, and
    // in wstETH once the Manager Safe adds it with updateAsset (Giel, Slack, Dec 2026)
    processRequestsIn(parameters, WETH, sharesPriceBand.weth),
    processRequestsIn(parameters, wstETH, sharesPriceBand.wsteth),
  ] satisfies PermissionList
