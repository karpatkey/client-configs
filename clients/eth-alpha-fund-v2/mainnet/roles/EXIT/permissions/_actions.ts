import { allow as allowAction } from "defi-kit/eth"
import {
  crvUSD,
  DAI,
  stETH,
  USDC,
  USDG,
  USDS,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"

const stablecoins = [crvUSD, DAI, USDC, USDG, USDS]

export default [
  // CowSwap - LSTs and claimed YB sell for WETH only (redemptions settle in WETH). EXIT cannot
  // buy into a position or turn the ETH book into stablecoins.
  allowAction.cowswap.swap({
    sell: [stETH, wstETH, weETH, YB],
    buy: [WETH],
  }),

  // CowSwap - stablecoins among themselves only: source the debt asset for a repay (DAI / USDS
  // on Spark, USDG on Aave v4) and crvUSD for the YieldBasis emergency_withdraw, or sell the
  // crvUSD it pays out.
  allowAction.cowswap.swap({ sell: stablecoins, buy: stablecoins }),
]
