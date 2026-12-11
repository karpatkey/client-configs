import { Parameters } from "../parameters"

export const rolesMod = "0x5A64ce3610Cd2835FC4dC52F9679e50969458022"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0x5d48084481660C97DecDEFE65482fD091d7FDe81",
  shares: "0xf180800f239f0ea0ED2F8156581fac2984cEe389",
  // OIV settlement guard, decided by ops: band -2% / +4% around the last settled price 1.00179097 WBTC per share (block 26494216),
  // floored; budget burst 5, then one call every 10 minutes. Re-centred with a PUR near an edge.
  settlementGuard: {
    sharesPriceMin: "98175515",
    sharesPriceMax: "104186260",
    callAllowance: {
      balance: 5,
      maxRefill: 5,
      refill: 1,
      periodSeconds: 600,
    },
  },
}
