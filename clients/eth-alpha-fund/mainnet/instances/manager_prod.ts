import { Parameters } from "../parameters"

export const rolesMod = "0xB70F1256B5dcd567443Fbf61346D62AfEDBEf374"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0x933eAA3F9b237bE3F8bd88BeEee643e7ae72595d",
  shares: "0xED01a1Fe4e020Ca901F43E17B6203A7e0cEa818C",
  // OIV settlement guard, decided by ops: band -2% / +4% around the last settled price 1.01538 WETH per share (block 26343371),
  // floored; budget burst 5, then one call every 10 minutes. Re-centred with a PUR near an edge.
  settlementGuard: {
    sharesPriceMin: "99507240",
    sharesPriceMax: "105599520",
    callAllowance: {
      balance: 5,
      maxRefill: 5,
      refill: 1,
      periodSeconds: 600,
    },
  },
}
