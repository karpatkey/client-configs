import { SettlementGuard } from "@/helpers"

export interface Parameters {
  avatar: `0x${string}`
  shares: `0x${string}`
  /**
   * OIV settlement guard on the settlement bot's role (manager instances only): one
   * SettlementGuard per settlement asset, as each asset has its own price per share. All entries
   * share one call budget.
   */
  settlementGuards?: ({ asset: `0x${string}` } & SettlementGuard)[]
}
