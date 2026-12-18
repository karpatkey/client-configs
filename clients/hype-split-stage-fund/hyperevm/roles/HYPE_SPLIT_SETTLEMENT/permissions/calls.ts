import { c } from "zodiac-roles-sdk"
import { PermissionList } from "@/types"
import { hyperEvm, allowanceKey } from "../../../addresses"
import { Parameters } from "../../../parameters"

// Role on the manager Roles mod (avatar: the Manager Safe, which holds OPERATOR on kpkShares).
export default (parameters: Parameters) =>
  [
    // kpkShares.processRequests(approve ids, reject ids, asset, sharePrice) - settle pending
    // subscriptions and redemptions. Only the asset (WHYPE) is pinned; ids and the share price
    // stay free (the contract limits the price to 30% from the last settled one per call), and
    // every call is counted against the HYPE_SPLIT_SETTLE_CALLS allowance.
    {
      targetAddress: parameters.shares,
      signature: "processRequests(uint256[],uint256[],address,uint256)",
      condition: c.calldataMatches(
        [undefined, undefined, hyperEvm.whype, undefined],
        ["uint256[]", "uint256[]", "address", "uint256"],
        { callWithinAllowance: allowanceKey.settleCalls }
      ),
    },
  ] satisfies PermissionList
