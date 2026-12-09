import { allow as allowAction } from "defi-kit/eth"
import {
  crvUSD,
  stETH,
  USDC,
  USDG,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"

export default [
  // CowSwap - unwind to WETH (redemptions settle in WETH) and USDC <-> USDG to repay. Sell
  // side only for the LSTs: EXIT cannot buy into a position. crvUSD both ways for the
  // YieldBasis emergency_withdraw (buy it to repay the LT's debt, sell any surplus it pays out).
  // YB sell-only, to unwind claimed gauge emissions.
  allowAction.cowswap.swap({
    sell: [crvUSD, stETH, wstETH, weETH, USDC, USDG, YB],
    buy: [WETH, crvUSD, USDC, USDG],
  }),
]
