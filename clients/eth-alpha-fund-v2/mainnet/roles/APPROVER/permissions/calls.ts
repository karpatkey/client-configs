import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { WETH, wstETH } from "@/addresses/eth"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

export default (parameters: Parameters) =>
  [
    // OIV Shares - approve/reject subscription and redemption requests settled in WETH, and
    // in wstETH once the Manager Safe adds it with updateAsset (Giel, Slack, Dec 2026)
    {
      ...allow.mainnet.oiv.shares.processRequests(
        undefined,
        undefined,
        c.or(WETH, wstETH),
        undefined
      ),
      targetAddress: parameters.shares,
    },
  ] satisfies PermissionList
