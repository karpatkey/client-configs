import { allow as allowAction } from "defi-kit/eth"
import { morpho } from "@/addresses/eth"
import { Parameters } from "../../../parameters"

// Only KPK USDT Prime comes from defi-kit. Every other venue is hand-scoped in calls.ts.
export default (parameters: Parameters) => [
  // Morpho VaultV2 - KPK USDT Prime: approve USDT to the vault, deposit for the avatar, withdraw /
  // redeem with receiver and owner pinned to the avatar. No mint, no forceDeallocate.
  allowAction.morphoVaults.deposit({ targets: [morpho.kpkUsdtPrimeV2] }),
]
