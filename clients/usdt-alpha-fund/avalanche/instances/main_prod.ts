import { Parameters } from "../parameters"

// Exec Roles Modifier: avatar and target = Portfolio Safe. Owner is the 12 h Exec Timelock
// 0x892CD2dCaa66F200654a8863CA10C3ef033C0225 since deployment (block 103321964), so Exec Roles
// changes go through the timelock. Same addresses as the fund on Ethereum.
export const rolesMod = "0x56CD7447e788Cf429e535D1A30Ec3F59c6D88D4E"
export const chainId = 43114

export const parameters: Parameters = {
  avatar: "0xdcE8FB76D95cD4654ed76f3fF5D56751f524260E", // Portfolio Safe
}
