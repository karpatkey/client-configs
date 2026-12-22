import { Parameters } from "../parameters"

export const rolesMod = "0xD01ccC8B69841A4E95fE8A3Faa224156B136B670"
export const chainId = 999

export const parameters: Parameters = {
  avatar: "0xd493E542554A74b5410Ffe9E6a39fc718a5FBa73",
  shares: "0x9483FfD0c1C8C9690a6d05e41d312C6Ef02A7799",
  // Settlement role: 2 processRequests calls per UTC day (the budget refills in full once a
  // day). No price band is set on this role: the contract's own 30% per call is the only bound.
  settleCallAllowance: {
    balance: 2,
    maxRefill: 2,
    refill: 2,
    periodSeconds: 86400,
  },
}
