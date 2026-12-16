import { Parameters } from "../parameters"

// Exec Roles Modifier: avatar and target = Portfolio Safe, owner = Exec Timelock (SC proposer).
// OPEN: the fund is not deployed on Avalanche yet. Fill rolesMod and avatar from the
// KpkOivFactory deployment before applying; the zero address fails closed until then.
export const rolesMod = "0x0000000000000000000000000000000000000000"
export const chainId = 43114

export const parameters: Parameters = {
  avatar: "0x0000000000000000000000000000000000000000", // OPEN: Portfolio Safe
}
