import { allow as allowAction } from "defi-kit/arb1"
import { ARB, morpho, syrupUSDG, USDG } from "@/addresses/arb1"
import { PermissionList } from "@/types"

export default [
  // CowSwap - sell the ARB claimed from Merkl for USDG
  allowAction.cowswap.swap({
    sell: [ARB],
    buy: [USDG],
  }),

  // CowSwap - USDG <-> syrupUSDG: buy the loop collateral and sell it back. Kept apart from the
  // ARB entry so ARB cannot be sold into syrupUSDG. Arbitrum has no native syrupUSDG mint/redeem.
  allowAction.cowswap.swap({
    sell: [syrupUSDG, USDG],
    buy: [syrupUSDG, USDG],
  }),

  // Morpho Market - Borrow USDG/syrupUSDG (91.5%) - syrupUSDG loop: supplyCollateral,
  // withdrawCollateral, borrow and repay, with onBehalf and receiver pinned to the avatar -
  // id: 0xfc2a80cb390c45e7e79ad24792123fbf5a96d4653db44e29646fa7af159dda7c
  allowAction.morphoMarkets.borrow({
    targets: [
      "0xfc2a80cb390c45e7e79ad24792123fbf5a96d4653db44e29646fa7af159dda7c",
    ],
  }),

  // Morpho Vaults - USDG: approve, deposit, withdraw and redeem, receiver and owner pinned to
  // the avatar
  allowAction.morphoVaults.deposit({
    targets: [morpho.gauntletUsdgPremium, morpho.steakhouseUsdgPro],
  }),
] satisfies PermissionList
