import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USDT } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// USDT Alpha, Ethereum. SETTLER (process_subscriptions_aave / process_redemptions_aave): deposits
// the approved USDT into Aave v3 Core and pulls a redemption shortfall back, for the avatar only.
// Same calls as the Aave v3 leg of MANAGER on the Exec modifier, which every Sub call also has to
// pass. No borrow, no collateral toggle, no rewards claim, no other asset.
export default (parameters: Parameters) =>
  [
    allowErc20Approve([USDT], [contracts.mainnet.aaveV3.poolCoreV3]),
    allow.mainnet.aaveV3.poolCoreV3.supply(USDT, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(USDT, undefined, c.avatar),
  ] satisfies PermissionList
