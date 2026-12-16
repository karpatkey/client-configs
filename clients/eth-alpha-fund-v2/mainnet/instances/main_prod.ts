import { Parameters } from "../parameters"

// Exec Roles Modifier: avatar and target = Portfolio Safe. Owner is the 72 h Exec Timelock
// 0x3265E4621F2da285E1742AD4412fF9C493fcF534 since 2026-12-14 (block 26629715). Before that the
// Manager Safe 0x910c9323aF58E22a454d3D6367f0e7191ca2cf0e held it, from 2026-12-09, to apply
// PUR 1 in one batch. Exec Roles changes go through the timelock.
export const rolesMod = "0xf798C0cce52D67F1515040CE76e9ABc0932d3e05"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xE21A7cb34d32a5d3493ddf61eF4Ba4Ee7643bB5c", // Portfolio Safe
  shares: "0xFf7a67F9423f8Ef0E0fafd78f987dFe8D7AA30F7", // kETH shares (KPK ETH Alpha Fund)
}
