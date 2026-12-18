// hype-split (stage fund ktestHype, portal client derive_stage) - Ethereum.
//
// Derive v3 is deployed on Ethereum only. The fund's Portfolio Safe (the avatar) owns the Derive
// account; its subaccounts, orders and session keys are Derive ledger state, and the only way to
// move assets in or out is the OnchainActionManager.
import { encodeBytes32String } from "defi-kit"

export const derive = {
  // OnchainActionManager (proxy). Live selector for session keys is submit(uint64,bytes);
  // the snippet in Derive's docs, submit(uint256,bytes), reverts.
  actionManager: "0xE366CcA474968e33b777E13905829A3b800CFAD3",
  // Derive's HYPE OFT on Ethereum: the token deposited into Derive and bridged back to HyperEVM.
  hypeOft: "0x0762365e088Fb8D285b295d782BB7b23690713e2",
  // Derive protocol labels (not ERC-20 addresses) that the ActionManager takes instead of a token.
  hypeLabel: "0x2dd469DB6ee0dBF0277F0f3021fd8a6486A751ce",
  usdcLabel: "0x57B03E14d409ADC7fAb6CFc44b5886CAD2D5f02b",
  // ActionType 51: SetSessionKey.
  actionTypeSetSessionKey: 51,
  // Derive's portfolio-margin manager id the fund's subaccounts are created under.
  portfolioManagerId: 6,
} as const

export const layerZero = {
  // LayerZero endpoint id of HyperEVM, the destination of the HYPE OFT send.
  hyperEvmEid: 30367,
} as const

// Allowance keys on the Roles mods (bytes32 strings).
export const allowanceKey = {
  hypeDeriveDeposit: encodeBytes32String(
    "HYPE_DERIVE_DEPOSIT"
  ) as `0x${string}`,
} as const
