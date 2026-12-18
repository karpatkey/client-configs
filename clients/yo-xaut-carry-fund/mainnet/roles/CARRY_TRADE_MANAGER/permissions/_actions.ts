import { allow as allowAction } from "defi-kit/eth"
import { USDC, XAUt } from "@/addresses/eth"

export default [
  // Aave v3 Core Market - Borrow/repay USDC for the avatar (onBehalfOf pinned): the debt leg,
  // with the USDC approval to the Pool that repay needs. No other borrow asset. The USDC vaults
  // are hand-scoped in calls.ts.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC"] }),

  // CowSwap - USDC -> XAUt, one way (sell and buy orders): the surplus sweep of the kpk-agents
  // carry-trade manager sells idle USDC for the fund's collateral. defi-kit adds the USDC
  // approval to the GPv2 vault relayer, pins the receiver to the avatar and caps the fee at 0.
  // appData is pinned to the sweep's fixed hash, keccak256 of the JSON built by kpk-agents
  // (CTM surplus sweep):
  // {"version":"1.11.0","appCode":"CarryTradeSurplusSweep","environment":"production","metadata":{"source":"kpk_agents_ctm_surplus_sweep"}}
  // so no order can carry a CoW partner fee (up to 1% to any address) or hooks.
  // No XAUt -> USDC, no other token. MANAGER (same fund) allows XAUt <-> USDC, which is the
  // layer the Sub modifier calls through.
  allowAction.cowswap.swap({
    sell: [USDC],
    buy: [XAUt],
    appData:
      "0x022f0657e4ba5d68e76cdd0de5b3c975187e3be3cb39ff7ddec665297163304a",
  }),
]
