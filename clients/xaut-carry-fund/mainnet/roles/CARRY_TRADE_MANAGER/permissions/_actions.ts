import { allow as allowAction } from "defi-kit/eth"
import { USDC, USDT, XAUt } from "@/addresses/eth"

export default [
  // CowSwap - XAUt <-> USDC, same set as MANAGER. XAUt is not tradable against any other
  // stablecoin.
  allowAction.cowswap.swap({
    sell: [XAUt, USDC],
    buy: [XAUt, USDC],
  }),

  // CowSwap - USDC <-> USDT, kept apart from the XAUt set so that XAUt stays tradable against
  // USDC only. Same set as MANAGER.
  allowAction.cowswap.swap({
    sell: [USDC, USDT],
    buy: [USDC, USDT],
  }),
]
