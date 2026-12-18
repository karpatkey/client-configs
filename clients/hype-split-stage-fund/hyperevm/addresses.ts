// hype-split (stage fund ktestHype, portal client derive_stage) - HyperEVM (chain 999).
//
// The shares token lives here. The operational stack (Safes, Roles mods) has the same addresses
// on Ethereum and HyperEVM.
import { encodeBytes32String } from "defi-kit"

export const hyperEvm = {
  // WHYPE (WETH9-style): deposit() wraps native HYPE, withdraw(uint256) unwraps.
  whype: "0x5555555555555555555555555555555555555555",
  // Derive's HYPE NativeOFTAdapter: send() takes native HYPE and bridges it to Ethereum.
  hypeAdapter: "0x1E0470Ef72d029Bdc87D3B8543Fb62fc04db9670",
} as const

export const layerZero = {
  // LayerZero endpoint id of Ethereum, the destination of the adapter send.
  ethereumEid: 30101,
} as const

// Allowance keys on the Roles mods (bytes32 strings).
export const allowanceKey = {
  settleCalls: encodeBytes32String("HYPE_SPLIT_SETTLE_CALLS") as `0x${string}`,
} as const
