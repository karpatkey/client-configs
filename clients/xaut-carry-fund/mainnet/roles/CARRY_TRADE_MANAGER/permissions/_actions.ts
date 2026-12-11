import { allow as allowAction } from "defi-kit/eth"
import { USDC, XAUt } from "@/addresses/eth"

export default [
  // Aave v3 Core Market - Borrow/repay USDC for the avatar (onBehalfOf pinned), with the USDC
  // approval to the Pool that repay needs. Same as MANAGER: no other borrow asset. The XAUt
  // collateral leg is hand-scoped in calls.ts.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC"] }),

  // CowSwap - XAUt <-> USDC, same set as MANAGER. No USDC <-> USDT set on the CTM (no
  // USDT debt there; MANAGER keeps it). XAUt is not tradable against any other stablecoin.
  allowAction.cowswap.swap({
    sell: [XAUt, USDC],
    buy: [XAUt, USDC],
  }),
]
