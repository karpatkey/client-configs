import { allow as allowAction } from "defi-kit/arb1"
import { syrupUSDG, USDG } from "@/addresses/arb1"
import { PermissionList } from "@/types"

export default [
  // CowSwap - sell-only syrupUSDG -> USDG, to repay the loop debt: Arbitrum has no syrupUSDG
  // redemption. EXIT cannot buy syrupUSDG.
  allowAction.cowswap.swap({
    sell: [syrupUSDG],
    buy: [USDG],
  }),
] satisfies PermissionList
