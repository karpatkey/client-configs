import { allow as allowAction } from "defi-kit/eth"
import {
  MORPHO,
  morpho,
  stETH,
  USDC,
  USDG,
  weETH,
  WETH,
  wstETH,
} from "@/addresses/eth"

export default [
  // Lido - stake ETH for stETH, wrap/unwrap wstETH, request and claim withdrawals in the
  // Lido queue (strategy 3 exit leg, and the base staking leg of strategy 1)
  allowAction.lido.deposit(),

  // CowSwap - rotate between WETH and the LSTs, and between the two borrowed stablecoins;
  // sell claimed MORPHO rewards. Proceeds go to the avatar only (defi-kit pins the receiver).
  allowAction.cowswap.swap({
    sell: [WETH, stETH, wstETH, weETH, USDC, USDG, MORPHO],
    buy: [WETH, stETH, wstETH, weETH, USDC, USDG],
  }),

  // Morpho Vaults - kpk ETH Yield v2 (strategy 5: idle WETH) and kpk USDC Yield v2
  // (strategy 1: the USDC sink for the stablecoin carry)
  allowAction.morphoVaults.deposit({
    targets: [morpho.kpkEthYieldV2, morpho.kpkUsdcYieldV2],
  }),
]
