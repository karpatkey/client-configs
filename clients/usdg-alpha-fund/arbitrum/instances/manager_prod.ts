import { Parameters } from "../parameters"

// Manager Roles Modifier: avatar = target = owner = Manager Safe
// 0x2745bd3CBbe7783e2FAd4971F79153AB1438090E, the only module enabled on the Manager Safe. It
// carries the APPROVER role of the subscription/redemption approver bot.
export const rolesMod = "0xEB4593a2074a8ED1A301D4905FDd8065f51c9569"
export const chainId = 42161

export const parameters: Parameters = {
  avatar: "0x2745bd3CBbe7783e2FAd4971F79153AB1438090E", // Manager Safe
  shares: "0x3722C9f4B3c916c432795AF45335C326696e2adf", // KPK USDG Alpha shares proxy
  // OIV settlement guard: -2% / +4% around the launch price 1 USDG per share (nothing settled yet,
  // so anchored on the launch price), 8 decimals; budget burst 5, then one call every 10 minutes.
  // Re-centred with a PUR near an edge.
  settlementGuard: {
    sharesPriceMin: "98000000",
    sharesPriceMax: "104000000",
    callAllowance: {
      balance: 5,
      maxRefill: 5,
      refill: 1,
      periodSeconds: 600,
    },
  },
}
