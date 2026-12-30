import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USDT } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// USDT Alpha, Ethereum. REQUESTS_AGENTS (request automations that follow a subscription or a
// redemption into Aave v3 Core): the same three calls as SETTLER, nothing more. The `*_aave` rows
// can run under either role key; the CTM requesters (not used for this fund today) would also use
// it. No collateral toggle, no rewards claim, no Aave v4, no other asset.
export default (parameters: Parameters) =>
  [
    allowErc20Approve([USDT], [contracts.mainnet.aaveV3.poolCoreV3]),
    allow.mainnet.aaveV3.poolCoreV3.supply(USDT, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(USDT, undefined, c.avatar),
  ] satisfies PermissionList
