import { Parameters } from "../parameters"

export const rolesMod = "0x55bE0EDEC903251dc4b82d7CDce0a4731620E520"
export const chainId = 999

export const parameters: Parameters = {
  avatar: "0x8C79753AAD88183f5747C91684d6C0CBfCB27476",
  shares: "0x23E32523b4a36C5Eed07aA83c3bDC02bd74D1579",
  // Settlement role: 2 processRequests calls per UTC day (the budget refills in full once a
  // day). No price band is set on this role: the contract's own 30% per call is the only bound.
  settleCallAllowance: {
    balance: 2,
    maxRefill: 2,
    refill: 2,
    periodSeconds: 86400,
  },
}
