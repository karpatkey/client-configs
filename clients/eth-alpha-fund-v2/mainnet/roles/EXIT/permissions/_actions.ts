import { allow as allowAction } from "defi-kit/eth"
import { stETH, USDC, USDG, weETH, WETH, wstETH } from "@/addresses/eth"

export default [
  // CowSwap - unwind to WETH (redemptions settle in WETH) and USDC <-> USDG to repay. Sell
  // side only for the LSTs: EXIT cannot buy into a position.
  allowAction.cowswap.swap({
    sell: [stETH, wstETH, weETH, USDC, USDG],
    buy: [WETH, USDC, USDG],
  }),
]
