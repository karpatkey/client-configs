import { allow as allowAction } from "defi-kit/eth"
import { USDC, USDT, XAUt } from "@/addresses/eth"

export default [
  // Aave v3 Core Market - Borrow/repay USDC and USDT for the avatar (onBehalfOf pinned), with the
  // USDC and USDT approvals to the Pool that repay needs. Same borrow assets as MANAGER. The XAUt
  // collateral leg is hand-scoped in calls.ts.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC", "USDT"] }),

  // Morpho Blue (market, loan USDT / collateral XAUt, LLTV 77%, oracle 0xc7d1...d9dC, AdaptiveCurveIRM)
  // - id: 0xb7843fe78e7e7fd3106a1b939645367967d1f986c2e45edb8932ad1896450877
  // supplyCollateral, withdrawCollateral, borrow and repay, with onBehalf and receiver fixed to the
  // avatar and empty callback data, plus the XAUt and USDT approvals to Morpho Blue. No other
  // market. Same as MANAGER (kpk-agents carry_trade_manager has the morpho_market venue kind).
  allowAction.morphoMarkets.borrow({
    targets: [
      "0xb7843fe78e7e7fd3106a1b939645367967d1f986c2e45edb8932ad1896450877",
    ],
  }),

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
