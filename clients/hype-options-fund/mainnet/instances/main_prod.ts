import { Parameters } from "../parameters"

export const rolesMod = "0x70d3AF44F4F64E84AABe71f783B1D35628ae9C89"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0xd493E542554A74b5410Ffe9E6a39fc718a5FBa73",
  deriveSubaccountIds: [126572],
  // Prod: the fund's one trading subaccount.
  maxWithdrawFeeUsdE18: 2n * 10n ** 18n,
  sessionKeys: [
    {
      // covered-call seller key: option order-book and RFQ trading scopes, expires 2027-02-16
      address: "0xfbE14730CA42448Df1A53db92e9c679F8a121a82",
      expiry: 1802736000,
      scopes: [6, 10],
      subaccountIds: [],
    },
    {
      // read-only key: no scopes, bound to subaccounts 126571 and 126572, expires 2027-02-16
      address: "0x07078E1676DB3F0DEa37de9dC6bCBc17Fa86d8b8",
      expiry: 1802736000,
      scopes: [],
      subaccountIds: [126571, 126572],
    },
  ],
  // 120 HYPE per week (refills in full every 7 days)
  depositAllowance: {
    balance: "120000000000000000000",
    maxRefill: "120000000000000000000",
    refill: "120000000000000000000",
    periodSeconds: 604800,
  },
}
