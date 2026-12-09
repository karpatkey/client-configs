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

// ether.fi withdrawal-queue assistant (KPK onchain accounting, delegatecall-only, not a proxy).
// Same verified source as eth-sdk `etherfi.assistant` (0xd45cB5B6791156f657D682b3c70689980f4fe8D5),
// but its ADAPTER() is the ADR 0030 adapter 0xd074FAf8D8f2909BE3E6D51c219916065c5d870A that this
// fund's NAV calculator 0x54EaD2A1dB7456cA917675Ea8908ec8A997c6214 reads; the eth-sdk one feeds
// v1's adapter.
export const etherfiWithdrawalAssistant =
  "0xD2EA372e6c1bA08cE3d20F4Ce69d68f13E1F92c4"
