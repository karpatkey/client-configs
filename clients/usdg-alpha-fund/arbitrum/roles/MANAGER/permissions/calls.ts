import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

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
