import { Parameters } from "../parameters"

// Exec Roles Modifier: avatar and target = Portfolio Safe. Owner is the Manager Safe
// 0x910c9323aF58E22a454d3D6367f0e7191ca2cf0e (moved from the deployer EOA on 2026-12-09 to apply
// PUR 1 in one batch). Goes to the Exec Timelock 0x9cb952605278fde3c4d5039abec4286b9a19bf10
// before the first external deposit.
export const rolesMod = "0xf798C0cce52D67F1515040CE76e9ABc0932d3e05"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xE21A7cb34d32a5d3493ddf61eF4Ba4Ee7643bB5c", // Portfolio Safe
  shares: "0xFf7a67F9423f8Ef0E0fafd78f987dFe8D7AA30F7", // kETH shares (KPK ETH Alpha Fund)
}
