// Aave v4 reserve ids. The v4 Spoke identifies reserves by a positional `uint256 reserveId`,
// not by token address: a (hub, asset) pair maps to one reserve. Read onchain with
// `getReserve(uint256)` on 19 Dec 2026 (Ethereum block 26666709). Every scoped call pins the id,
// so a reserve listed later is not reachable by the role.

// Main Spoke 0x94e7A5dCbE816e498b89aB752661904E2F56c485, Core Hub
// 0xCca852Bc40e560adC3b1Cc58CA5b55638ce826c9.
export const aaveV4MainReserve = {
  usdtCore: 8, // USDT
} as const
