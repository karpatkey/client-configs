import { Parameters } from "../../../parameters"

// Nothing from defi-kit: withdraw and redeem are hand-scoped in calls.ts, so the role gets no
// approve and no deposit.
export default (parameters: Parameters) => []
