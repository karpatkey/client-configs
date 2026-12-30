import { allow as allowAction } from "defi-kit/eth"
import { morpho } from "@/addresses/eth"
import { Parameters } from "../../../parameters"

// Only KPK USDT Prime comes from defi-kit. Every other call is hand-scoped in calls.ts (Aave v3
// Core, the two pinned Aave v4 reserves and KPK USDT Yield), so the role gets no collateral toggle,
// no rewards claim and no borrow.
export default (parameters: Parameters) => [
  // Morpho VaultV2 - KPK USDT Prime: approve USDT to the vault, deposit for the avatar, withdraw /
  // redeem with receiver and owner pinned to the avatar. No mint, no forceDeallocate.
  allowAction.morphoVaults.deposit({ targets: [morpho.kpkUsdtPrimeV2] }),
]
