import { allow as allowAction } from "defi-kit/eth"
import { USDC, XAUt } from "@/addresses/eth"

export default [
  // CowSwap - sell claimed Merkl rewards for the fund's collateral: [USDC] -> [XAUt]
  allowAction.cowswap.swap({
    sell: [USDC],
    buy: [XAUt],
  }),
]
