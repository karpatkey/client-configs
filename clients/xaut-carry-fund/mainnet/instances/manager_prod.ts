import { Parameters } from "../parameters"

export const rolesMod = "0x6E00e2da1266157E0f8899890fa18bD2BF7b5A75"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xE0CCE55E47c39a49D79B2EE4eDea623668596C77",
  shares: "0xDa35793Dc733fEFfb294938F95ff3B593170f9F8",
  // OIV settlement guard, decided by ops: band -2% / +4% around the last settled price 1.00282128 XAUt per share (block 26532499),
  // floored; budget burst 5, then one call every 10 minutes. Re-centred with a PUR near an edge.
  settlementGuard: {
    sharesPriceMin: "98276485",
    sharesPriceMax: "104293413",
    callAllowance: {
      balance: 5,
      maxRefill: 5,
      refill: 1,
      periodSeconds: 600,
    },
  },
}
