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

// Settlement price band per asset for APPROVER's processRequests: price per share in the asset,
// 8 decimals (1e8 = 1 asset per share), both bounds exclusive. The Manager Safe re-sets the band
// when NAV drifts out of it.
// WETH: the fund launches at 1 WETH per share, band 0.95 to 1.05.
// wstETH: 1 / stEthPerToken() = 0.79900696 wstETH per share (read 10 Dec 2026), band +/-5%.
export const sharesPriceBand = {
  weth: { min: 95_000_000n, max: 105_000_000n },
  wsteth: { min: 75_905_661n, max: 83_895_731n },
} as const

// ether.fi withdrawal-queue assistant (KPK onchain accounting, delegatecall-only, not a proxy).
// Same verified source as eth-sdk `etherfi.assistant` (0xd45cB5B6791156f657D682b3c70689980f4fe8D5),
// but its ADAPTER() is the ADR 0030 adapter 0xd074FAf8D8f2909BE3E6D51c219916065c5d870A that this
// fund's NAV calculator 0x54EaD2A1dB7456cA917675Ea8908ec8A997c6214 reads; the eth-sdk one feeds
// v1's adapter.
export const etherfiWithdrawalAssistant =
  "0xD2EA372e6c1bA08cE3d20F4Ce69d68f13E1F92c4"

// Safe's own SafeMigration library for the upgrade to Safe 1.5.0 (verified, delegatecall-only,
// immutable targets set in its constructor): singleton 0xFf51A5898e281Db6DfC7855790607438dF2ca44b
// (Safe 1.5.0, non-L2), L2 singleton 0xEdd160fEBBD92E350D4D398fb636302fccd67C7e, fallback handler
// 0x3EfCBb83A4A7AfcB4F68D501E2c2203a38be77f4. The Portfolio Safe runs the non-L2 1.4.1 singleton
// 0x41675C099F32341bf84BFc5382aF534df5c7461a (read 10 Dec 2026), hence the non-L2 path.
export const safeMigration150 = "0x6439e7ABD8Bb915A5263094784C5CF561c4172AC"
