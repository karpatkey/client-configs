import { WETH, wstETH } from "@/addresses/eth"
import { Parameters } from "../parameters"

// Manager Roles Modifier: avatar, target and owner = Manager Safe
export const rolesMod = "0x40eA207fF7dC95081935aB62c719161DecC2a8d6"
export const chainId = 1

// S1 settlement guard call budget, shared by every settlement asset (one allowance key). Set
// onchain with setAllowance by the Manager Safe; applying the role does not set it.
const callAllowance = {
  balance: 12,
  maxRefill: 12,
  refill: 1,
  periodSeconds: 600,
}

export const parameters: Parameters = {
  avatar: "0x910c9323aF58E22a454d3D6367f0e7191ca2cf0e", // Manager Safe
  shares: "0xFf7a67F9423f8Ef0E0fafd78f987dFe8D7AA30F7", // kETH shares (KPK ETH Alpha Fund)
  // Inclusive price bands, price per share in the asset with 8 decimals (getLastSettledPrice
  // units). Re-centred with a PUR once the price is within 1% of an edge.
  settlementGuards: [
    // WETH: the fund launches at 1 WETH per share, band 0.95 to 1.05
    {
      asset: WETH,
      sharesPriceMin: "95000000",
      sharesPriceMax: "105000000",
      callAllowance,
    },
    // wstETH: 1 / stEthPerToken() = 0.79900696 wstETH per share (10 Dec 2026), band +/-5%
    {
      asset: wstETH,
      sharesPriceMin: "75905661",
      sharesPriceMax: "83895731",
      callAllowance,
    },
  ],
}
