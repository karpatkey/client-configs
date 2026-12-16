import { allow as allowAction } from "defi-kit/eth"
import { morpho, WETH, wstETH } from "@/addresses/eth"

export default [
  // CowSwap - WETH -> wstETH, one way (sell orders and buy orders), used when wstETH trades
  // below the Lido rate. defi-kit adds the WETH approval to the GPv2 vault relayer, pins the
  // receiver to the avatar and caps the fee at 0. appData is pinned to the sweeper's fixed hash,
  // keccak256 of the JSON built by kpk-agents weth_wsteth_sweep build_app_data():
  // {"version":"1.11.0","appCode":"WethWstethSweep","environment":"production","metadata":{"source":"kpk_agents_weth_wsteth_sweep"}}
  // so no order can carry a CoW partner fee (up to 1% to any address) or hooks.
  // No wstETH -> WETH, no other token.
  allowAction.cowswap.swap({
    sell: [WETH],
    buy: [wstETH],
    appData:
      "0x047372c87bc1dcbe6cb05da3b63a1966349d5010b46f0827842845965b82fc68",
  }),

  // Morpho Vaults - kpk ETH Yield v2: deposit, withdraw and redeem with receiver and owner
  // fixed to the avatar, plus the WETH approval to the vault. No other vault.
  allowAction.morphoVaults.deposit({ targets: [morpho.kpkEthYieldV2] }),
]
