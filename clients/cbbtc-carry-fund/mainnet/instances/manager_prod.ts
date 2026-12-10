import { Parameters } from "../parameters"

export const rolesMod = "0xbbE468a3eeC2c38543378A99e20255f23C790E67"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xC1eb5AA95D7Ed67aE92f5d611628Ed0725e5D9f0",
  shares: "0xA9F836AfefAc083262113A7EF1FD01051Cd579bc",
  // OIV settlement guard, decided by ops: band -2% / +4% around the last settled price 1.00179118 cbBTC per share (block 26595135),
  // floored; budget burst 5, then one call every 10 minutes. Re-centred with a PUR near an edge.
  settlementGuard: {
    sharesPriceMin: "98175535",
    sharesPriceMax: "104186282",
    callAllowance: {
      balance: 5,
      maxRefill: 5,
      refill: 1,
      periodSeconds: 600,
    },
  },
}
