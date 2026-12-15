import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

export default (parameters: Parameters) =>
  [
    // Merkl - Claim USDC incentives accrued by the kpk USDC Yield RWA vault position.
    // Claim + CowSwap of the reward tokens into XAUt (see _actions.ts): rewards land in
    // the avatar Safe and the swap receiver is pinned to it. `users` is pinned to the
    // avatar Safe so the role can never claim to a third party; `tokens`/`amounts`/
    // `proofs` stay open because the merkle proof binds them. One `c.or` branch per array
    // length: arity == number of reward tokens settled in a single claim.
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
  ] satisfies PermissionList
