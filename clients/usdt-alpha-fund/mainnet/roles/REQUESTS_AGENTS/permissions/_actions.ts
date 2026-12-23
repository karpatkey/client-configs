import { Parameters } from "../../../parameters"

// Nothing from defi-kit: every call is hand-scoped in calls.ts (USDT on Aave v3 Core and the two pinned
// Aave v4 reserves), so the role gets no collateral toggle, no rewards claim and no borrow.
export default (parameters: Parameters) => []
