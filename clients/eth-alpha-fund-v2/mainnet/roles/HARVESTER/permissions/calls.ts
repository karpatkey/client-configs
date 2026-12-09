import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { YB } from "@/addresses/eth"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

export default (parameters: Parameters) =>
  [
    // Merkl - Claim incentives accrued by the avatar. Claim-only: rewards land in the
    // Portfolio Safe and any swap or redeployment is a separate, MANAGER-gated action.
    // `users` is pinned to the avatar Safe so the role can never claim to a third party;
    // `tokens`/`amounts`/`proofs` stay open because the merkle proof binds them. One `c.or`
    // branch per array length (number of reward tokens settled in a single claim).
    allow.mainnet.merkl.angleDistributor.claim(
      c.or(
        [parameters.avatar],
        [parameters.avatar, parameters.avatar],
        [parameters.avatar, parameters.avatar, parameters.avatar],
        [
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
        ],
        [
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
        ]
      )
    ),

    // YieldBasis - claim YB emissions from the yb-WETH gauge. claim(reward, user) always
    // pays `user`, pinned to the avatar Safe; reward pinned to YB. The YB -> WETH sale is the
    // CowSwap entry in _actions.ts.
    allow.mainnet.yieldBasis.ybWethGauge["claim(address,address)"](
      YB,
      parameters.avatar
    ),
  ] satisfies PermissionList
