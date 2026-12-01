// Aave v4 - Gold Spoke (0x65407b940966954b23dfA3caA5C0702bB42984DC) reserve ids.
//
// The v4 Spoke identifies reserves by a positional `uint256 reserveId`, not by token
// address: a (hub, asset) pair maps to one reserve. The ids below were read on-chain with
// `getReserve(uint256)` (block 26,536,155). Every scoped call pins them explicitly, so a
// reserve that is added later is not reachable by the role. The Spoke has 8 reserves, all on
// the Core Hub 0xCca852Bc40e560adC3b1Cc58CA5b55638ce826c9; the other four (2 RLUSD, 4 frxUSD,
// 5 EURC, 6 GHO) are not listed.
export const aaveV4GoldReserve = {
  xautCore: 0, // XAUt, Core Hub asset 14 - collateral only (not borrowable)
  usdcCore: 1, // USDC, Core Hub asset 5 - borrowable
  usdgCore: 3, // USDG, Core Hub asset 8 - borrowable
  usdtCore: 7, // USDT, Core Hub asset 4 - borrowable
} as const
