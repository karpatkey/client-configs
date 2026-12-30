import { Parameters } from "../../../parameters"

// Nothing from defi-kit: every call is hand-scoped in calls.ts (Aave v3 Core, the two pinned Aave v4
// reserves and the two KPK Morpho USDT vaults), so the role gets withdraw / redeem only. The
// defi-kit Morpho vault action would add approve and deposit.
export default (parameters: Parameters) => []
