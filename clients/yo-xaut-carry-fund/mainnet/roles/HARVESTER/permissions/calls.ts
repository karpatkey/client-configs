import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

export default (parameters: Parameters) =>
  [
    // Merkl - Claim the incentives accrued by the avatar (kpk USDC Yield RWA position, other
    // USDC venues and the Aave v4 Core Hub USDC borrow campaign). Claim + CowSwap of the
    // reward tokens into XAUt (see _actions.ts): rewards land in the avatar Safe and the swap
    // receiver is pinned to it. `users` is pinned to the avatar Safe so the role can never
    // claim to a third party; `tokens`/`amounts`/`proofs` stay open because the merkle proof
    // binds them. One `c.or` branch per array length: arity == number of reward tokens
    // settled in a single claim. The Exec MANAGER role (which the Sub modifier is a member of)
    // already carries the same claim, so no Exec change is needed.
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
