import { SettlementGuard } from "@/helpers"

export interface Parameters {
  avatar: `0x${string}`
  shares: `0x${string}`
  /**
   * S1 settlement guard on APPROVER (manager instance only): one SettlementGuard per settlement
   * asset, as each asset has its own price per share. All entries share one call budget.
   */
  settlementGuards?: ({ asset: `0x${string}` } & SettlementGuard)[]
}
