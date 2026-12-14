import { allow as allowAction } from "defi-kit/eth"
import { morpho, USDC, USDT, XAUt } from "@/addresses/eth"

export default [
  // Aave v3 Core Market - Deposit/withdraw XAUt
  allowAction.aave_v3.deposit({ market: "Core", targets: ["XAUt"] }),
  // Aave v3 Core Market - Borrow/repay USDC and USDT (eMode 43 XAUt collateral)
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC", "USDT"] }),

  // Morpho Vault - kpk USDC Yield v2
  allowAction.morphoVaults.deposit({ targets: [morpho.kpkUsdcYieldV2] }),
  // Morpho Vault - YO Ecosystem Vault
  allowAction.morphoVaults.deposit({ targets: [morpho.kpkYoEcosystem] }),

  // CowSwap - XAUt <-> USDC
  allowAction.cowswap.swap({
    sell: [XAUt, USDC],
    buy: [XAUt, USDC],
  }),

  // CowSwap - USDC <-> USDT, kept apart from the XAUt set so that XAUt stays tradable against
  // USDC only. Covers the stablecoins borrowable on the Aave v4 Gold Spoke: swap a USDT borrow
  // into USDC for the Morpho vaults and back to repay.
  allowAction.cowswap.swap({
    sell: [USDC, USDT],
    buy: [USDC, USDT],
  }),
]
