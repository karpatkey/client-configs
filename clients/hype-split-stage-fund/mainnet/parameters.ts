export interface SessionKey {
  /** The Derive session key (an EOA the agents sign with, off-chain). */
  address: `0x${string}`
  /** Unix seconds. */
  expiry: number
  /** Derive scope codes: 6 trade:orderbook:option, 10 trade:rfq:option; none for a read-only key. */
  scopes: readonly number[]
  /** Subaccounts the key is bound to; empty means all of the owner's. */
  subaccountIds: readonly number[]
}

export interface Allowance {
  balance: string
  /** 0 = no cap, as the Roles mod stores it (uint128 max). */
  maxRefill: string
  refill: string
  periodSeconds: number
}

export interface Parameters {
  /** Portfolio Safe, the avatar of the Roles mods. */
  avatar: `0x${string}`
  /** Derive subaccounts of the avatar that deposit and withdraw are pinned to. */
  deriveSubaccountIds: readonly [number, ...number[]]
  /** Ceiling on the fee a Derive withdrawal may carry, USD with 18 decimals. */
  maxWithdrawFeeUsdE18: bigint
  /** The session keys the Manager Safe may register or revoke on Derive, each by its whole payload. */
  sessionKeys: readonly SessionKey[]
  /** HYPE_DERIVE_DEPOSIT: how much HYPE may be deposited into Derive (set on this mod). */
  depositAllowance: Allowance
}
