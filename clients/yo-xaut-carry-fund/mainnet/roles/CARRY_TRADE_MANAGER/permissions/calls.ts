import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho, USDC, USDT, XAUt, yo } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4GoldReserve as reserve } from "../../../addresses"
import { Parameters } from "../../../parameters"

const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const goldSpoke = contracts.mainnet.aaveV4.goldSpoke

// The USDC vaults the manager deploys the borrowed USDC into.
const usdcVaults = [
  morpho.kpkUsdcYieldV2,
  morpho.kpkUsdcYieldRWA,
  morpho.kpkYoEcosystem,
]

// Gold Spoke borrowable stablecoins the manager may use: USDC (1) and USDT (7), Core Hub.
const goldDebt = c.or(reserve.usdcCore, reserve.usdtCore)

// The kpk-agents carry-trade manager for this fund, on its own signer (replaces the HF
// keeper). Only the calls the manager signs: XAUt collateral on Aave v3 Core (supply, enable as
// collateral, withdraw), USDC debt (borrow / repay, in _actions.ts), and the borrowed USDC
// deposited into and withdrawn from kpk USDC Yield v2, kpk USDC Yield RWA and the YO Ecosystem
// Vault, always for the avatar. A vault is drained with `withdraw` by amount, never `redeem`,
// `mint` or `forceDeallocate`. yoUSD Edge (YO Protocol) takes a deposit for the avatar and exits
// through `requestRedeem` with receiver and owner pinned to the avatar. No USDC supply on Aave
// (the manager does not supply its own borrow venue), no Compound v3, no eMode switch (the
// MANAGER sets category 43), no swaps, nothing on behalf of or to a third party.
//
// The same XAUt collateral / USDC and USDT debt cycle is also scoped on the Aave v4 Gold Spoke
// (supply, enable as collateral, withdraw, borrow, repay), always for the avatar. Not on the
// Spoke: USDG and every other reserve, `updateUserDynamicConfig` / `updateUserRiskPremium` (the
// Spoke refreshes both inside borrow, withdraw and setUsingAsCollateral; the MANAGER keeps
// them), position managers, multicall, permitReserve, liquidationCall, CoW swaps.
export default (parameters: Parameters) =>
  [
    // Aave v3 Core Market - XAUt collateral: supply for the avatar, enable as collateral (only
    // ever `true`), withdraw to the avatar. The Pool pulls XAUt on supply, hence the approval.
    // Hand-scoped rather than defi-kit's aave_v3.deposit, which would also let the role
    // disable XAUt as collateral and claim rewards.
    // XAUt is also approved to the Aave v4 Gold Spoke, which pulls it on supply.
    allowErc20Approve([XAUt], [poolCoreV3, goldSpoke]),
    allow.mainnet.aaveV3.poolCoreV3.setUserUseReserveAsCollateral(XAUt, true),
    allow.mainnet.aaveV3.poolCoreV3.supply(XAUt, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(XAUt, undefined, c.avatar),

    // Aave v4 Gold Spoke (0x65407b94...84DC, Core Hub) - XAUt collateral and USDC / USDT debt,
    // always for the avatar. Reserves are pinned by id (see addresses.ts): XAUt 0 for supply,
    // withdraw and enable as collateral (only ever `true`, as on v3); USDC 1 and USDT 7 for
    // borrow and repay. The Spoke pulls USDC / USDT on repay, hence their approvals below
    // (spender = the Spoke; amount open so a reset to 0 works). Hand-scoped, Aave v4 is not in
    // defi-kit. Same shape as the MANAGER's Gold Spoke scope, minus the user refresh calls.
    allowErc20Approve([USDC, USDT], [goldSpoke]),
    allow.mainnet.aaveV4.goldSpoke.setUsingAsCollateral(
      reserve.xautCore,
      true,
      c.avatar
    ),
    allow.mainnet.aaveV4.goldSpoke.supply(
      reserve.xautCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.goldSpoke.withdraw(
      reserve.xautCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.goldSpoke.borrow(goldDebt, undefined, c.avatar),
    allow.mainnet.aaveV4.goldSpoke.repay(goldDebt, undefined, c.avatar),

    // Morpho Vaults - USDC approval, deposit and withdraw for the avatar, per vault.
    // Hand-scoped rather than defi-kit's morphoVaults.deposit, which would also grant `redeem`.
    allowErc20Approve([USDC], usdcVaults),
    ...usdcVaults.flatMap((vault) => [
      {
        ...allow.mainnet.morpho.vault.deposit(undefined, c.avatar),
        targetAddress: vault,
      },
      {
        ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
        targetAddress: vault,
      },
    ]),

    // yoUSD Edge (YO Protocol, USDC) - oracle-priced ERC-4626 with an async exit: the
    // `yo_vault` supply position kind. Deposit for the avatar; exit through `requestRedeem`
    // with receiver and owner pinned to the avatar (the USDC is pushed to the avatar, at once
    // or when YO fulfils). Not scoped: `redeem` (an alias of `requestRedeem` the manager never
    // sends), `withdraw` (always reverts), `mint`, share `transfer` / `approve`. Same legs as
    // the MANAGER's Edge scope, hand-scoped as defi-kit has no action for this vault.
    allowErc20Approve([USDC], [yo.usdEdge]),
    allow.mainnet.yo.edgeVault.deposit(undefined, c.avatar),
    allow.mainnet.yo.edgeVault.requestRedeem(undefined, c.avatar, c.avatar),
  ] satisfies PermissionList
