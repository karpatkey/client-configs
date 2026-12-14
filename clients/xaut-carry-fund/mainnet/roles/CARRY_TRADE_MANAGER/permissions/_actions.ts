import { allow as allowAction } from "defi-kit/eth"
import { USDC, USDT, XAUt } from "@/addresses/eth"

export default [
  // Aave v3 Core Market - Borrow/repay USDC and USDT for the avatar (onBehalfOf pinned), with the
  // USDC and USDT approvals to the Pool that repay needs. Same borrow assets as MANAGER. The XAUt
  // collateral leg is hand-scoped in calls.ts.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC", "USDT"] }),

  // CowSwap - XAUt <-> USDC, same set as MANAGER. XAUt is not tradable against any other
  // stablecoin.
  allowAction.cowswap.swap({
    sell: [XAUt, USDC],
    buy: [XAUt, USDC],
  }),

  // CowSwap - USDC <-> USDT, kept apart from the XAUt set so that XAUt stays tradable against
  // USDC only. Same set as MANAGER: moves between USDT debt and the USDC vaults during the
  // switch from USDC to USDT borrowing.
  allowAction.cowswap.swap({
    sell: [USDC, USDT],
    buy: [USDC, USDT],
  }),
]
