import { allow as allowAction } from "defi-kit/eth"
import { WBTC, morpho, USDC, USDG } from "@/addresses/eth"

export default [
  // Aave v3 Core Market (venue_kind: aave_v3) - Borrow/repay USDC and USDT for the avatar
  // (onBehalfOf pinned): the debt leg when the fund runs on Aave v3 Core instead of the v4 Core
  // Hub lines. Also approves each asset to the Pool for the repay. No GHO, USDG or RLUSD.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC", "USDT"] }),

  // Spark (venue_kind: spark) - Borrow/repay USDC and USDT for the avatar (onBehalfOf pinned),
  // with the approvals for the repay. No USDS. The WBTC collateral legs are hand-scoped in
  // calls.ts.
  allowAction.spark.borrow({ targets: ["USDC", "USDT"] }),

  // Morpho Blue (venue_kind: morpho_market) - the USDC/WBTC (86%) and USDT/WBTC (86%) markets,
  // pinned by id: supplyCollateral, withdrawCollateral, borrow and repay, with onBehalf and
  // receiver fixed to the avatar and empty callback data, plus the WBTC / USDC / USDT approvals
  // to Morpho Blue. No other market.
  // - USDC/WBTC (86%) - id: 0x3a85e619751152991742810df6ec69ce473daef99e28a64ab2340d7b7ccfee49
  // - USDT/WBTC (86%) - id: 0xa921ef34e2fc7a27ccc50ae7e4b154e16c9799d3387076c421423ef52ac4df99
  allowAction.morphoMarkets.borrow({
    targets: [
      "0x3a85e619751152991742810df6ec69ce473daef99e28a64ab2340d7b7ccfee49",
      "0xa921ef34e2fc7a27ccc50ae7e4b154e16c9799d3387076c421423ef52ac4df99",
    ],
  }),

  // CowSwap - USDG <-> USDC both ways (sell and buy orders): USDG borrowed on the Aave v4 Core
  // Hub line is sold for USDC before it goes into the vaults, and USDC is swapped back to USDG
  // to repay. Same scope as HF_KEEPER.
  allowAction.cowswap.swap({ sell: [USDC, USDG], buy: [USDC, USDG] }),

  // CowSwap - USDC -> WBTC, one way (sell and buy orders): the surplus sweep of the kpk-agents
  // carry-trade manager sells idle USDC for the fund's collateral. defi-kit adds the USDC
  // approval to the GPv2 vault relayer, pins the receiver to the avatar and caps the fee at 0.
  // appData is pinned to the sweep's fixed hash, keccak256 of the JSON built by kpk-agents
  // (CTM surplus sweep):
  // {"version":"1.11.0","appCode":"CarryTradeSurplusSweep","environment":"production","metadata":{"source":"kpk_agents_ctm_surplus_sweep"}}
  // so no order can carry a CoW partner fee (up to 1% to any address) or hooks.
  // No WBTC -> USDC, no other token.
  allowAction.cowswap.swap({
    sell: [USDC],
    buy: [WBTC],
    appData:
      "0x022f0657e4ba5d68e76cdd0de5b3c975187e3be3cb39ff7ddec665297163304a",
  }),

  // Morpho Vaults - kpk USDC Yield v2, and kpk USDC Prime v2 / kpk USDT Prime v2 where a
  // borrowed USDC or USDT is parked (the automation has no swap leg): deposit, withdraw and
  // redeem with receiver and owner fixed to the avatar, plus the approval of the vault's asset.
  // No forceDeallocate on the Prime vaults.
  allowAction.morphoVaults.deposit({
    targets: [
      morpho.kpkUsdcPrimeV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdtPrimeV2,
    ],
  }),
]
