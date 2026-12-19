// Aave v4 reserve ids. The v4 Spoke identifies reserves by a positional `uint256 reserveId`,
// not by token address. Read onchain with `getReserve(uint256)` on 16 Dec 2026. Every scoped
// call pins them, so a reserve listed later is not reachable by the role.

// Main Spoke 0x435272CefF93a1E657E8ABfdf0A13e95900A3a56, Core Hub
// 0xd07369fAE4A5BB13c9Ce446B052c7867B1AbDf6e. USAT is reserve 6 and stays out of scope.
export const aaveV4MainReserve = {
  usdtCore: 3, // USDt
} as const
