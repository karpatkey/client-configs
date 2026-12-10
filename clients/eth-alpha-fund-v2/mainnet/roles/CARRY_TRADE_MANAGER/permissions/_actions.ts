import { allow as allowAction } from "defi-kit/eth"
import { morpho, USDC, USDG } from "@/addresses/eth"

export default [
  // Aave v3 Core Market (venue_kind: aave_v3) - Borrow/repay USDC for the avatar (onBehalfOf
  // pinned): the debt leg when the fund runs on Aave v3 Core instead of the v4 lines. Also
  // approves USDC to the Pool for the repay. No USDT, GHO or USDG.
  allowAction.aave_v3.borrow({ market: "Core", targets: ["USDC"] }),

  // CowSwap - USDG <-> USDC both ways (sell and buy orders): USDG borrowed on an Aave v4 Core
  // Hub line is sold for USDC before it goes into the vaults, and USDC is swapped back to USDG
  // to repay.
  allowAction.cowswap.swap({ sell: [USDC, USDG], buy: [USDC, USDG] }),

  // Morpho Vaults - kpk USDC Prime v2 and kpk USDC Yield v2: deposit, withdraw and redeem with
  // receiver and owner fixed to the avatar, plus the USDC approval
  allowAction.morphoVaults.deposit({
    targets: [morpho.kpkUsdcPrimeV2, morpho.kpkUsdcYieldV2],
  }),
]
