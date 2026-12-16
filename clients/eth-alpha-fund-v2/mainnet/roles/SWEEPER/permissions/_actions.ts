import { allow as allowAction } from "defi-kit/eth"
import { morpho, WETH, wstETH } from "@/addresses/eth"

export default [
  // CowSwap - WETH -> wstETH, one way (sell orders and buy orders), used when wstETH trades
  // below the Lido rate. defi-kit adds the WETH approval to the GPv2 vault relayer, pins the
  // receiver to the avatar and caps the fee at 0. No wstETH -> WETH, no other token.
  allowAction.cowswap.swap({ sell: [WETH], buy: [wstETH] }),

  // Morpho Vaults - kpk ETH Yield v2: deposit, withdraw and redeem with receiver and owner
  // fixed to the avatar, plus the WETH approval to the vault. No other vault.
  allowAction.morphoVaults.deposit({ targets: [morpho.kpkEthYieldV2] }),
]
