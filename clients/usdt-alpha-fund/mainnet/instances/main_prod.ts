import { Parameters } from "../parameters"

// Exec Roles Modifier: avatar and target = Portfolio Safe. Owner is the 12 h Exec Timelock
// 0x892CD2dCaa66F200654a8863CA10C3ef033C0225 (proposer = EOA 0x524075B4d1C91F91F27893f4640ca980785d1e58,
// executor open), so Exec Roles changes go through the timelock. Same addresses as the fund on
// Avalanche.
export const rolesMod = "0x56CD7447e788Cf429e535D1A30Ec3F59c6D88D4E"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xdcE8FB76D95cD4654ed76f3fF5D56751f524260E", // Portfolio Safe
  shares: "0x1f206347FFe1CA7b52A6663A8bE32cb2a3f5557D", // KPK USDT Alpha shares proxy
}
