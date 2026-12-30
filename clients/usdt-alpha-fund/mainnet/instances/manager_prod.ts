import { Parameters } from "../parameters"

// Manager Roles Modifier: avatar = target = Manager Safe 0xaCBF5eA0C5a8D639B5C170113b44f9Ce5f6B0C18
// (also its owner), the only module enabled on the Manager Safe. It carries the APPROVER role of
// the subscription/redemption approver bot.
export const rolesMod = "0x104EE8035f6B198a5a2A620Da4d8aec73cd2082d"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xaCBF5eA0C5a8D639B5C170113b44f9Ce5f6B0C18", // Manager Safe
  shares: "0x1f206347FFe1CA7b52A6663A8bE32cb2a3f5557D", // KPK USDT Alpha shares proxy
  // OIV settlement guard. Proposed values, to be confirmed by ops (Sisyphos) in review: band -2% / +4%
  // around the last settled price 1.00000000 USDT per share (block 26695005), the same as the live
  // OIV funds; budget burst 5, then one call every 10 minutes. Re-centred with a PUR near an edge.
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
