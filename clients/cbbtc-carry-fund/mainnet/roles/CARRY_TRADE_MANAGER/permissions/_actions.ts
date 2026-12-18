import { allow as allowAction } from "defi-kit/eth"
import { cbBTC, morpho, USDC, USDG } from "@/addresses/eth"

export default [
  // Aave v3 Core Market (venue_kind: aave_v3) - Borrow/repay USDC for the avatar (onBehalfOf
  // pinned): the debt leg when the fund runs on Aave v3 Core instead of the v4 Core Hub lines
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC"] }),

  // Spark (venue_kind: spark) - Borrow/repay USDC for the avatar (onBehalfOf pinned), with the
  // USDC approval for the repay. No USDS or USDT. The cbBTC collateral legs are hand-scoped in
  // calls.ts. MANAGER already holds the same borrow.
  allowAction.spark.borrow({ targets: ["USDC"] }),

  // CowSwap - USDG <-> USDC both ways (sell and buy orders): USDG borrowed on the Aave v4 Core
  // Hub line is sold for USDC before it goes into the vaults, and USDC is swapped back to USDG
  // to repay. Same scope as HF_KEEPER.
  allowAction.cowswap.swap({ sell: [USDC, USDG], buy: [USDC, USDG] }),

  // CowSwap - USDC -> cbBTC, one way (sell and buy orders): the surplus sweep of the kpk-agents
  // carry-trade manager sells idle USDC for the fund's collateral. defi-kit adds the USDC
  // approval to the GPv2 vault relayer, pins the receiver to the avatar and caps the fee at 0.
  // appData is pinned to the sweep's fixed hash, keccak256 of the JSON built by kpk-agents
  // (CTM surplus sweep):
  // {"version":"1.11.0","appCode":"CarryTradeSurplusSweep","environment":"production","metadata":{"source":"kpk_agents_ctm_surplus_sweep"}}
  // so no order can carry a CoW partner fee (up to 1% to any address) or hooks.
  // No cbBTC -> USDC, no other token.
  allowAction.cowswap.swap({
    sell: [USDC],
    buy: [cbBTC],
    appData:
      "0x022f0657e4ba5d68e76cdd0de5b3c975187e3be3cb39ff7ddec665297163304a",
  }),

  // Morpho Blue (venue_kind: morpho_market) - the USDC/cbBTC (86%) market, pinned by id:
  // supplyCollateral, withdrawCollateral, borrow and repay, with onBehalf and receiver fixed to
  // the avatar and empty callback data, plus the cbBTC / USDC approvals to Morpho Blue. No other
  // market. MANAGER already holds the same market.
  // - USDC/cbBTC (86%) - id: 0x64d65c9a2d91c36d56fbc42d69e979335320169b3df63bf92789e2c8883fcc64
  allowAction.morphoMarkets.borrow({
    targets: [
      "0x64d65c9a2d91c36d56fbc42d69e979335320169b3df63bf92789e2c8883fcc64",
    ],
  }),

  // Morpho Vaults - kpk USDC Yield v2 and the KPK-curated YO Ecosystem Vault (USDC)
  allowAction.morphoVaults.deposit({
    targets: [morpho.kpkUsdcYieldV2, morpho.kpkYoEcosystem],
  }),
]
