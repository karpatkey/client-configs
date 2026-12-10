import { allow as allowAction } from "defi-kit/eth"
import { USD3, USDC, WBTC } from "@/addresses/eth"

export default [
  // CowSwap - sell claimed Merkl rewards for the fund's collateral: [USDC, USD3] -> [WBTC]
  allowAction.cowswap.swap({
    sell: [USDC, USD3],
    buy: [WBTC],
  }),
]
