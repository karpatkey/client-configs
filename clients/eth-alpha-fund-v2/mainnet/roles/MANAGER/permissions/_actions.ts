import { allow as allowAction } from "defi-kit/eth"
import {
  crvUSD,
  MORPHO,
  morpho,
  stETH,
  USDC,
  USDG,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"

export default [
  // Aave v3 Core - supply WETH and the LSTs (v1's main venue). No borrowing here: WETH
  // borrow = LST looping, kept out of the core.
  allowAction.aave_v3.deposit({ market: "Core", targets: ["WETH"] }),
  allowAction.aave_v3.deposit({ market: "Core", targets: ["wstETH"] }),
  allowAction.aave_v3.deposit({ market: "Core", targets: ["weETH"] }),

  // Spark - supply WETH and the LSTs (as in v1), no borrowing
  allowAction.spark.deposit({ targets: ["WETH"] }),
  allowAction.spark.deposit({ targets: ["wstETH"] }),
  allowAction.spark.deposit({ targets: ["weETH"] }),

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

  // Morpho Vaults - kpk ETH Yield v2 (strategy 5: idle WETH) and kpk USDC Yield v2
  // (strategy 1: the USDC sink for the stablecoin carry)
  allowAction.morphoVaults.deposit({
    targets: [morpho.kpkEthYieldV2, morpho.kpkUsdcYieldV2],
  }),
]
