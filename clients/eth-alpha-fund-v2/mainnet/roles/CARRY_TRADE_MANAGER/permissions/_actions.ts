import { allow as allowAction } from "defi-kit/eth"
import { morpho, USDC, USDG } from "@/addresses/eth"

export default [
  // Aave v3 Core Market (venue_kind: aave_v3) - Borrow/repay USDC for the avatar (onBehalfOf
  // pinned): the debt leg when the fund runs on Aave v3 Core instead of the v4 lines. Also
  // approves USDC to the Pool for the repay. No USDT, GHO or USDG.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC"] }),

  // Aave v3 Core Market - Borrow/repay WETH for the avatar (onBehalfOf pinned), with the WETH
  // approval to the Pool for the repay: the WETH-debt counterpart of the USDC carry (CTM WETH,
  // prepared ahead of the 72h timelocks with PUR 3, unused until needed). Needs MANAGER's PUR 3
  // WETH borrow. E-mode is in calls.ts.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["WETH"] }),

  // Aave v3 Prime Market (venue_kind: aave_v3) - Borrow/repay USDC for the avatar (onBehalfOf
  // pinned), with the USDC approval to the Prime Pool. The wstETH collateral leg is in calls.ts.
  allowAction.aave_v3.borrow({ market: "Prime", targets: ["USDC"] }),

  // Aave v3 Prime Market - Borrow/repay WETH for the avatar (CTM WETH, as on Core)
  allowAction.aave_v3.borrow({ market: "Prime", targets: ["WETH"] }),

  // CowSwap - USDG <-> USDC both ways (sell and buy orders): USDG borrowed on an Aave v4 Core
  // Hub line is sold for USDC before it goes into the vaults, and USDC is swapped back to USDG
  // to repay.
  allowAction.cowswap.swap({ sell: [USDC, USDG], buy: [USDC, USDG] }),

  // Morpho Blue (venue_kind: morpho_market) - the wstETH/USDC and weETH/USDC 86% markets,
  // pinned by id: supplyCollateral, withdrawCollateral, borrow and repay, with onBehalf and
  // receiver fixed to the avatar and empty callback data, plus the wstETH / weETH / USDC
  // approvals to Morpho Blue. No other market.
  // - wstETH/USDC (86%) - id: 0x7e585a933ffe8443c371b4f8cfeb4430f5f6a14c2f32a898c26662c67a1cb8b8
  // - wstETH/USDC (86%) - id: 0xb323495f7e4148be5643a4ea4a8221eef163e4bccfdedc2a6f4696baacbc86cc
  // - weETH/USDC (86%) - id: 0x85252bb8485c99bba46fe149c7dd2aad83672640f53c630890673cf1848ba16e
  allowAction.morphoMarkets.borrow({
    targets: [
      "0x7e585a933ffe8443c371b4f8cfeb4430f5f6a14c2f32a898c26662c67a1cb8b8",
      "0x85252bb8485c99bba46fe149c7dd2aad83672640f53c630890673cf1848ba16e",
      "0xb323495f7e4148be5643a4ea4a8221eef163e4bccfdedc2a6f4696baacbc86cc",
    ],
  }),

  // Morpho Vaults - kpk USDC Prime v2, kpk USDC Yield v2 and kpk USDC Yield RWA: deposit,
  // withdraw and redeem with receiver and owner fixed to the avatar, plus the USDC approval.
  // kpk ETH Yield v2 0x5dbf760b4fd0cDdDe0366b33aEb338b2A6d77725 (CTM WETH): the sink for
  // borrowed WETH, same scope, plus the WETH approval.
  allowAction.morphoVaults.deposit({
    targets: [
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcPrimeV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ],
  }),

  // Spark (venue_kind: spark) - Borrow/repay DAI, USDC and USDS for the avatar (onBehalfOf
  // pinned), with the approvals for the repay. The wstETH / weETH collateral legs are in
  // calls.ts. WETH added for the WETH-debt carry (CTM WETH).
  allowAction.spark.borrow({ targets: ["DAI", "USDC", "USDS", "WETH"] }),
]
