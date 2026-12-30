import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho } from "@/addresses/arb1"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// EXIT (position exit agents, on the Sub Roles Modifier): withdraw only, into the avatar Safe.
// No approve, no deposit, nothing that can put funds into a venue.
export default (parameters: Parameters) =>
  [morpho.gauntletUsdgPremium, morpho.steakhouseUsdgPro].flatMap((vault) => [
    {
      ...allow.arbitrumOne.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: vault,
    },
    {
      ...allow.arbitrumOne.morpho.vault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: vault,
    },
  ]) satisfies PermissionList
