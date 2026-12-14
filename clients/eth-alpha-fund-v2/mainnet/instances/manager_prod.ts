import { WETH, wstETH } from "@/addresses/eth"
import { Parameters } from "../parameters"

// Manager Roles Modifier: avatar, target and owner = Manager Safe
export const rolesMod = "0x40eA207fF7dC95081935aB62c719161DecC2a8d6"
export const chainId = 1

// S1 settlement guard call budget, shared by every settlement asset (one allowance key). Set
// onchain with setAllowance by the Manager Safe; applying the role does not set it.
const callAllowance = {
  balance: 5,
  maxRefill: 5,
  refill: 1,
  periodSeconds: 600,
}

export const parameters: Parameters = {
  avatar: "0x910c9323aF58E22a454d3D6367f0e7191ca2cf0e", // Manager Safe
  shares: "0xFf7a67F9423f8Ef0E0fafd78f987dFe8D7AA30F7", // kETH shares (KPK ETH Alpha Fund)
  // Inclusive price bands, price per share in the asset with 8 decimals (getLastSettledPrice
  // units), -2% / +4% around the launch price. Re-centred (PUR + Manager Safe tx) once the price
  // is within 1% of an edge.
  settlementGuards: [
    // WETH: the fund launches at 1 WETH per share, band 0.98 to 1.04
    {
      asset: WETH,
      sharesPriceMin: "98000000",
      sharesPriceMax: "104000000",
      callAllowance,
    },
    // wstETH: 1 / stEthPerToken() = 0.79900696 wstETH per share (10 Dec 2026), band -2% / +4%
    // (floored). Drifts at the fund yield minus the stETH staking rate.
    {
      asset: wstETH,
      sharesPriceMin: "78302682",
      sharesPriceMax: "83096723",
      callAllowance,
    },
  ],
}
