export interface CallAllowance {
  balance: number
  /** 0 = no cap, as the Roles mod stores it (uint128 max). */
  maxRefill: number
  refill: number
  periodSeconds: number
}

export interface Parameters {
  /** Portfolio Safe, the avatar of the exec and sub Roles mods. */
  avatar: `0x${string}`
  /** kpkShares proxy (the manager mod's avatar is the Manager Safe, which operates it). */
  shares: `0x${string}`
  /** HYPE_SPLIT_SETTLE_CALLS: how many processRequests calls the settlement role may make (manager mod only). */
  settleCallAllowance?: CallAllowance
}
