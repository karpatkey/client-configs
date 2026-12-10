import { allow as allowAction } from "defi-kit/eth"
import { USDC, WBTC } from "@/addresses/eth"

export default [
  // CowSwap - sell claimed Merkl rewards for the fund's collateral: [USDC] -> [WBTC]
  allowAction.cowswap.swap({
    sell: [USDC],
    buy: [WBTC],
  }),
]
