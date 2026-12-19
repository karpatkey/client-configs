// Aave v4 reserve ids. The v4 Spoke identifies reserves by a positional `uint256 reserveId`,
// not by token address: a (hub, asset) pair maps to one reserve. Read onchain with
// `getReserve(uint256)` / `getReserveId(hub, assetId)` on 19 Dec 2026 (Ethereum block 26666924).
// Every scoped call pins the id, so a reserve listed later is not reachable by the role.

// Main Spoke 0x94e7A5dCbE816e498b89aB752661904E2F56c485 - Core Hub
// 0xCca852Bc40e560adC3b1Cc58CA5b55638ce826c9 (USDT = hub asset 4), the only Main Spoke USDT reserve.
export const aaveV4MainReserve = {
  usdtCore: 8, // USDT, Core Hub, addCap 50M
} as const

// Bluechip Spoke 0x973a023A77420ba610f06b3858aD991Df6d85A08 - Prime Hub
// 0x943827DCA022D0F354a8a8c332dA1e5Eb9f9F931 (USDT = hub asset 5). The Prime Hub lists USDT on
// this one supplying Spoke (addCap 20M; two other Prime Hub spokes have addCap 0 / are not
// Spoke-ABI). Reserve 10 of the same Spoke is USDT on the Core Hub with addCap 0 (borrow side
// only, not supplyable) and is NOT granted.
export const aaveV4BluechipReserve = {
  usdtPrime: 5, // USDT, Prime Hub, addCap 20M
} as const
