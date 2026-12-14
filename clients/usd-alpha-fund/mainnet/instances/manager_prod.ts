import { USDC, USDT } from "@/addresses/eth"
import { Parameters } from "../parameters"

// Live Manager Roles Modifier (v2.1.0), the only module enabled on the Manager Safe. The v2.1.1
// redeploy 0x733D15743659f9F70a2aa031a0Ec566d62Fd470F is not enabled; point here at it only in
// the batch that switches the Manager Safe over, with the guard applied to it first.
export const rolesMod = "0x988A15711CCDF16C06010bb41AaEBF39e407cD7F"
export const chainId = 1

// OIV settlement guard call budget, shared by both settlement assets (one allowance key): burst 5,
// then one call every 10 minutes. Set onchain with setAllowance by the Manager Safe.
const callAllowance = {
  balance: 5,
  maxRefill: 5,
  refill: 1,
  periodSeconds: 600,
}

export const parameters: Parameters = {
  avatar: "0x7Bb5e307eDf80630f153BD28789b4365eFe4cce3",
  shares: "0x6D1a4C0878aD24793b1655ae1f78Cfa4522Ba765",
  // Inclusive price bands, price per share in the asset with 8 decimals (getLastSettledPrice
  // units), decided by ops: -2% / +4% around the current price, floored. Re-centred with a PUR
  // near an edge.
  settlementGuards: [
    // USDC: last settled price 1.02941442 USDC per share (block 26579172)
    {
      asset: USDC,
      sharesPriceMin: "100882613",
      sharesPriceMax: "107059099",
      callAllowance,
    },
    // USDT: NAV-implied price 1.030817 USDT per share (block 26601602); the last USDT
    // approval (block 25687822) is older and 2% off NAV
    {
      asset: USDT,
      sharesPriceMin: "101020066",
      sharesPriceMax: "107204968",
      callAllowance,
    },
  ],
}
