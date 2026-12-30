import { Parameters } from "../parameters"

// Manager Roles Modifier (owner = avatar = the Manager Safe). APPROVER lives here.
export const rolesMod = "0xD2b1b2098828B3e19473851d9a7CA3D9a5f8E36A"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xA77F081767461862cc2697B359b19bF200d86C44",
  shares: "0x0ebE43Ea0A56270C6d2F0C15Ca9DC2B7161455F6",
  // OIV settlement guard, same rule as the other Carry funds: band -2% / +4% around the last settled price 1.0007583 XAUt per share
  // (settled in block 26686906), floored; budget burst 5, then one call every 10 minutes. Re-centred with a PUR near an edge.
  settlementGuard: {
    sharesPriceMin: "98074313",
    sharesPriceMax: "104078863",
    callAllowance: {
      balance: 5,
      maxRefill: 5,
      refill: 1,
      periodSeconds: 600,
    },
  },
}
