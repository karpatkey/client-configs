import { weETH, wstETH } from "@/addresses/eth"

// Aave v4 reserve ids. The v4 Spoke identifies reserves by a positional `uint256 reserveId`,
// not by token address: a (hub, asset) pair maps to one reserve. Read onchain with
// `getReserve(uint256)` on 9 Dec 2026. Every scoped call pins them, so a reserve listed later
// is not reachable by the role.

// Main Spoke 0x94e7A5dCbE816e498b89aB752661904E2F56c485, all on the Core Hub
// 0xCca852Bc40e560adC3b1Cc58CA5b55638ce826c9
export const aaveV4MainReserve = {
  wethCore: 0, // WETH - CF 84%, borrowable (not scoped for borrow: no ETH debt in PUR 1)
  wstethCore: 1, // wstETH - CF 82%, collateral only
  weethCore: 2, // weETH - CF 81%, collateral only
  usdcCore: 7, // USDC - borrowable
  usdgCore: 11, // USDG - borrowable
} as const

// Bluechip Spoke 0x973a023A77420ba610f06b3858aD991Df6d85A08 (Prime Hub
// 0x943827DCA022D0F354a8a8c332dA1e5Eb9f9F931 unless noted). No weETH reserve on this Spoke.
export const aaveV4BluechipReserve = {
  wstethPrime: 3, // wstETH, Prime Hub - CF 85.5%, collateral only
  usdcPrime: 4, // USDC, Prime Hub - borrowable
  usdcCore: 7, // USDC, Core Hub - borrowable
  usdgCore: 11, // USDG, Core Hub - borrowable
} as const

// Uniswap v4 wstETH/weETH 0.01% pool, id
// 0x034ccdd486fef2d354315b8a9efa2221bf3c2173e59c247516de4d890d3a80f1 (keccak of this key, and
// the PositionManager's poolKeys(), checked onchain 9 Dec 2026). No hooks.
export const uniswapV4WstethWeethPoolKey = {
  currency0: wstETH, // sorts below weETH
  currency1: weETH,
  fee: 100,
  tickSpacing: 1,
  hooks: "0x0000000000000000000000000000000000000000",
} as const
