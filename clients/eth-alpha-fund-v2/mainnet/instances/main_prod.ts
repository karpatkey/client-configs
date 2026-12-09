import { Parameters } from "../parameters"

// Exec Roles Modifier: avatar and target = Portfolio Safe. Owner today is the deployer EOA
// 0xF0Cf1e3Ec6264b03241826f5b2aBda17B4352A75 (to be handed over).
export const rolesMod = "0xf798C0cce52D67F1515040CE76e9ABc0932d3e05"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xE21A7cb34d32a5d3493ddf61eF4Ba4Ee7643bB5c", // Portfolio Safe
  shares: "0xFf7a67F9423f8Ef0E0fafd78f987dFe8D7AA30F7", // kETH shares (KPK ETH Alpha Fund)
}
