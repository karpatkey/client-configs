import { allow as allowAction } from "defi-kit/arb1"
import { ARB, morpho, USDG } from "@/addresses/arb1"
import { PermissionList } from "@/types"

export default [
  // CowSwap - sell the ARB claimed from Merkl for USDG
  allowAction.cowswap.swap({
    sell: [ARB],
    buy: [USDG],
  }),

  // Morpho Vaults - USDG: approve, deposit, withdraw and redeem, receiver and owner pinned to
  // the avatar
  allowAction.morphoVaults.deposit({
    targets: [morpho.gauntletUsdgPremium, morpho.steakhouseUsdgPro],
  }),
] satisfies PermissionList
