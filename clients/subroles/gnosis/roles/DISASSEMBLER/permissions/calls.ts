import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"

export default [
  allowErc20Approve(
    [contracts.gnosis.aaveV3.aGnoWXDAI],
    [contracts.gnosis.aaveV3.wrappedTokenGatewayV3]
  ),
  // pool and onBehalfOf pinned: the gateway mints the aTokens to onBehalfOf,
  // so either left free sends the attached xDAI anywhere.
  allow.gnosis.aaveV3.wrappedTokenGatewayV3.depositETH(
    contracts.gnosis.aaveV3.poolV3,
    c.avatar,
    undefined,
    { send: true }
  ),

  allowErc20Approve(
    [contracts.gnosis.spark.sDai],
    [contracts.gnosis.spark.savingsXdaiAdapter]
  ),
  allow.gnosis.spark.savingsXdaiAdapter.depositXDAI(c.avatar, { send: true }),
] satisfies PermissionList
