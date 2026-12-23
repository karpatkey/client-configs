import { Parameters } from "../../../parameters"

// Nothing from defi-kit: Aave v3 is hand-scoped in calls.ts (USDT supply / withdraw only), so the
// role does not get defi-kit's collateral toggle or rewards claim.
export default (parameters: Parameters) => []
