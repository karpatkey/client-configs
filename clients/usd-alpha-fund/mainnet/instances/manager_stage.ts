import { USDC, USDT } from "@/addresses/eth"
import { Parameters } from "../parameters"

export const rolesMod = "0xeC0C907DA1df3331F76C361FC4F5Ad6c4e643B46"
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
  avatar: "0xc9bf24C05131495d1A1e96Cb00F9F9a315B97978",
  shares: "0x097774aEB590128fBfA22E598F2A4D7FD49D1EFa",
  // Inclusive price bands, price per share in the asset with 8 decimals (getLastSettledPrice
  // units), decided by ops: -2% / +4% around the current price, floored. Re-centred with a PUR
  // near an edge.
  settlementGuards: [
    // USDC: last settled price 0.95631177 USDC per share (block 25590966)
    {
      asset: USDC,
      sharesPriceMin: "93718553",
      sharesPriceMax: "99456424",
      callAllowance,
    },
    // USDT: last settled price 0.95582778 USDT per share (block 25639504)
    {
      asset: USDT,
      sharesPriceMin: "93671122",
      sharesPriceMax: "99406089",
      callAllowance,
    },
  ],
}
