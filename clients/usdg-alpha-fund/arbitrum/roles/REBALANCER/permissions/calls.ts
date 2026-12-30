import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// REBALANCER sits on the Sub Roles Modifier and runs through the Exec Roles MANAGER. Same scope as
// MANAGER, written out so a later MANAGER addition does not widen this role by itself.
export default (parameters: Parameters) =>
  [
    // Merkl - claim the incentives accrued by the avatar (Morpho vault campaigns, paid in ARB).
    // `users` is pinned to the avatar; `tokens`/`amounts`/`proofs` stay open because the merkle
    // proof binds them. One `c.or` branch per array length.
    allow.arbitrumOne.merkl.angleDistributor.claim(
      c.or(
        [parameters.avatar],
        [parameters.avatar, parameters.avatar],
        [parameters.avatar, parameters.avatar, parameters.avatar]
      )
    ),
  ] satisfies PermissionList
