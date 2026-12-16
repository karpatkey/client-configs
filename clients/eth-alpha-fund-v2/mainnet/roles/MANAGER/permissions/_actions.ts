import { allow as allowAction } from "defi-kit/eth"
import {
  crvUSD,
  DAI,
  MORPHO,
  morpho,
  stETH,
  USDC,
  USDG,
  USDS,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"

export default [
  // Aave v3 Core - supply WETH and the LSTs (v1's main venue)
  allowAction.aave_v3.deposit({ market: "Core", targets: ["WETH"] }),
  allowAction.aave_v3.deposit({ market: "Core", targets: ["wstETH"] }),
  allowAction.aave_v3.deposit({ market: "Core", targets: ["weETH"] }),

  // Aave v3 Core - borrow / repay USDC for the avatar against the LSTs (strategy 1 on Aave v3,
  // the CARRY_TRADE_MANAGER sub-role's `venue_kind: aave_v3` debt leg)
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC"] }),

  // Aave v3 Core - borrow / repay WETH for the avatar against wstETH / weETH (PUR 3: ETH debt,
  // LST looping). defi-kit pins the asset to WETH and onBehalfOf to the avatar and adds the WETH
  // approval to the Pool for the repay. The E-mode is set through `setUserEMode` in calls.ts.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["WETH"] }),

  // Aave v3 Prime - supply wstETH and borrow / repay USDC against it (strategy 1 on the Prime
  // market, the CARRY_TRADE_MANAGER sub-role's other `venue_kind: aave_v3` venue). weETH is not
  // listed on Prime.
  allowAction.aave_v3.deposit({ market: "Prime", targets: ["wstETH"] }),
  allowAction.aave_v3.borrow({ market: "Prime", targets: ["USDC"] }),

  // Aave v3 Prime - borrow / repay WETH for the avatar against wstETH (PUR 3, E-mode 1
  // "wstETH/WETH")
  allowAction.aave_v3.borrow({ market: "Prime", targets: ["WETH"] }),

  // Spark - supply WETH and the LSTs (as in v1); borrow / repay DAI, USDC and USDS against the
  // LSTs (strategy 1 on Spark, the CARRY_TRADE_MANAGER sub-role's `venue_kind: spark` debt leg).
  // WETH added in PUR 3 (ETH debt against wstETH / weETH; E-mode 1 "ETH" covers wstETH only).
  allowAction.spark.deposit({ targets: ["WETH"] }),
  allowAction.spark.deposit({ targets: ["wstETH"] }),
  allowAction.spark.deposit({ targets: ["weETH"] }),
  allowAction.spark.borrow({ targets: ["DAI", "USDC", "USDS", "WETH"] }),

  // Lido - stake ETH for stETH, wrap/unwrap wstETH, request and claim withdrawals in the
  // Lido queue (strategy 3 exit leg, and the base staking leg of strategy 1)
  allowAction.lido.deposit(),

  // CowSwap - rotate between WETH and the LSTs, and between the two borrowed stablecoins;
  // sell claimed MORPHO and YB rewards; crvUSD both ways for the YieldBasis emergency_withdraw.
  // Proceeds go to the avatar only (defi-kit pins the receiver).
  allowAction.cowswap.swap({
    sell: [WETH, stETH, wstETH, weETH, crvUSD, USDC, USDG, MORPHO, YB],
    buy: [WETH, stETH, wstETH, weETH, crvUSD, USDC, USDG],
  }),

  // CowSwap - stablecoins among themselves, DAI and USDS included (Spark debt): the parent
  // permission for EXIT's stablecoin swaps. DAI / USDS do not trade against the ETH side.
  allowAction.cowswap.swap({
    sell: [crvUSD, DAI, USDC, USDG, USDS],
    buy: [crvUSD, DAI, USDC, USDG, USDS],
  }),

  // Morpho Blue - the wstETH/USDC and weETH/USDC 86% markets, pinned by id (strategy 1 on
  // Morpho, the CARRY_TRADE_MANAGER sub-role's `venue_kind: morpho_market`): supplyCollateral,
  // withdrawCollateral, borrow and repay for the avatar, with the approvals to Morpho Blue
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

  // Morpho Vaults - kpk ETH Yield v2 (strategy 5: idle WETH), kpk USDC Prime v2, kpk USDC
  // Yield v2 and kpk USDC Yield RWA (strategy 1: the USDC sinks for the stablecoin carry)
  allowAction.morphoVaults.deposit({
    targets: [
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcPrimeV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ],
  }),
]
