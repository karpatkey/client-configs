import { Parameters } from "../parameters"

export const rolesMod = "0x658293330D9d595be50Db4a7d3999B475058b577"
export const chainId = 1

export const parameters: Parameters = {
  avatar: "0x8C79753AAD88183f5747C91684d6C0CBfCB27476",
  deriveSubaccountIds: [122118, 122119, 123861],
  // Stage: the three subaccounts of the stage fund.
  maxWithdrawFeeUsdE18: 25n * 10n ** 18n,
  sessionKeys: [
    {
      // covered-call seller key: option order-book and RFQ trading scopes, expires 2027-02-16
      address: "0x65a014509d6E1B8950C691C18F9Cc6650FcCc196",
      expiry: 1802736000,
      scopes: [6, 10],
      subaccountIds: [],
    },
  ],
  // 120 HYPE once, for the life of the mod (no refill)
  depositAllowance: {
    balance: "120000000000000000000",
    maxRefill: "0",
    refill: "0",
    periodSeconds: 0,
  },
}
