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

// CowSwap appData of every EXIT order, pinned as in SWEEPER: keccak256 of
// {"version":"1.11.0","appCode":"YieldBasisExit","environment":"production","metadata":{"source":"kpk_eth_alpha_v2_exit_yieldbasis"}}
// (no CoW partner fee, no hooks). One document for the whole role; an order must carry it exactly.
const exitAppData =
  "0x32bfeec503061aac8ddf7a99644a5fc194734d42c9d647ce90d939ca97add180"

export default [
  // CowSwap - LSTs and claimed YB sell for WETH only (redemptions settle in WETH). EXIT cannot
  // buy into a position. The only way from the ETH side to stablecoins is WETH -> crvUSD below.
  allowAction.cowswap.swap({
    sell: [stETH, wstETH, weETH, YB],
    buy: [WETH],
    appData: exitAppData,
  }),

  // CowSwap - stablecoins among themselves only: source the debt asset for a repay (DAI / USDS
  // on Spark, USDG on Aave v4) and crvUSD for the YieldBasis emergency_withdraw, or sell the
  // crvUSD it pays out.
  allowAction.cowswap.swap({
    sell: [crvUSD, DAI, USDC, USDG, USDS],
    buy: [crvUSD, DAI, USDC, USDG, USDS],
    appData: exitAppData,
  }),

  // CowSwap - WETH -> crvUSD, one way: the crvUSD that the YieldBasis emergency_withdraw pulls
  // from the Portfolio Safe when market 10 is killed after ETH has fallen. Fallback only: in an
  // emergency the Manager Safe buys the crvUSD and exits first, and no automation may trigger
  // this (Giel, 23 Dec 2026).
  // Own entry on purpose: WETH in the stablecoin list, or crvUSD in the LST buy list, would open
  // more pairs.
  allowAction.cowswap.swap({
    sell: [WETH],
    buy: [crvUSD],
    appData: exitAppData,
  }),
]
