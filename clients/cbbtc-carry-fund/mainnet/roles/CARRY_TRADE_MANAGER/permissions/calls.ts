import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { cbBTC, compoundV3, morpho, USDC, USDG, yo } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4BluechipReserve as reserve } from "../../../addresses"
import { Parameters } from "../../../parameters"

const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const sparkPool = contracts.mainnet.spark.poolV3
const curveUsdgUsdcPool = contracts.mainnet.curve.usdgUsdcPool

// The kpk-agents carry-trade manager for this fund, on its own signer: cbBTC collateral on the
// Bluechip Spoke (reserve 2, Prime Hub), debt on the Core Hub USDC (7) and USDG (11) lines, the
// borrowed stablecoin deployed into the two kpk USDC vaults and the KPK-curated YO Ecosystem
// Vault. Only the calls the manager signs: no other reserve, no WBTC, no stablecoin supply,
// nothing on behalf of or to a third party.
// The same legs exist on the Aave v3 Core pool (cbBTC collateral, USDC debt) for `venue_kind:
// aave_v3`, on Spark (same assets, `venue_kind: spark`), on Morpho Blue (the USDC/cbBTC 86%
// market, `venue_kind: morpho_market`; _actions.ts) and on the Compound v3 Institutional Market
// (ciUSDCv3, same assets).
export default (parameters: Parameters) =>
  [
    // Aave v3 Core Market (venue_kind: aave_v3) - cbBTC collateral: supply for the avatar, enable
    // as collateral (only ever `true`), withdraw to the avatar. The Pool pulls cbBTC on supply,
    // hence the approval. Hand-scoped rather than defi-kit's aave_v3.deposit, which would also
    // let the role disable cbBTC as collateral and claim rewards.
    allowErc20Approve([cbBTC], [poolCoreV3]),
    allow.mainnet.aaveV3.poolCoreV3.setUserUseReserveAsCollateral(cbBTC, true),
    allow.mainnet.aaveV3.poolCoreV3.supply(cbBTC, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(cbBTC, undefined, c.avatar),

    // Spark (venue_kind: spark) - cbBTC collateral: supply for the avatar, enable as collateral
    // (only ever `true`), withdraw to the avatar. The Pool pulls cbBTC on supply, hence the
    // approval. Borrow / repay USDC and its approval are in _actions.ts. Hand-scoped rather than
    // defi-kit's spark.deposit, which would also let the role disable cbBTC as collateral.
    allowErc20Approve([cbBTC], [sparkPool]),
    allow.mainnet.spark.poolV3.setUserUseReserveAsCollateral(cbBTC, true),
    allow.mainnet.spark.poolV3.supply(cbBTC, undefined, c.avatar),
    allow.mainnet.spark.poolV3.withdraw(cbBTC, undefined, c.avatar),

    // Aave v4 Bluechip Spoke - The Spoke pulls the asset on supply (cbBTC) and on repay (USDC,
    // USDG), hence the approvals.
    allowErc20Approve([cbBTC, USDC, USDG], [bluechipSpoke]),

    // Aave v4 Bluechip Spoke - cbBTC collateral (reserve 2): supply, enable as collateral (only
    // ever `true`), withdraw for a redemption or the unwind
    allow.mainnet.aaveV4.bluechipSpoke.setUsingAsCollateral(
      reserve.cbbtcPrime,
      true,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.supply(
      reserve.cbbtcPrime,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.withdraw(
      reserve.cbbtcPrime,
      undefined,
      c.avatar
    ),

    // Aave v4 Bluechip Spoke - Borrow / repay the USDC (7) and USDG (11) Core Hub lines
    allow.mainnet.aaveV4.bluechipSpoke.borrow(
      reserve.usdcCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.borrow(
      reserve.usdgCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.repay(
      reserve.usdcCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.repay(
      reserve.usdgCore,
      undefined,
      c.avatar
    ),

    // Compound v3 - Institutional Market (ciUSDCv3) - the Aave v3 Core legs on Comet: cbBTC
    // collateral, USDC debt. supply / withdraw(asset, amount) always act for msg.sender, the
    // avatar: supply cbBTC adds collateral and supply USDC repays; withdraw cbBTC removes
    // collateral and withdraw USDC borrows. USDC supplied past the debt stays a USDC supply
    // position of the avatar. The Comet pulls the asset from the caller, hence the approvals.
    // No WBTC, no To / From variants, allow / allowBySig, transfers or buyCollateral. Same
    // hand-scoping as MANAGER.
    allowErc20Approve([cbBTC, USDC], [compoundV3.ciUSDCv3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(cbBTC, USDC)),
      targetAddress: compoundV3.ciUSDCv3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(cbBTC, USDC)),
      targetAddress: compoundV3.ciUSDCv3,
    },

    // Curve - USDG/USDC StableSwap-NG pool (coins(0) USDG, coins(1) USDC): atomic swap both
    // ways, for a same-transaction repay of the USDG debt. The 4-argument `exchange` pays
    // msg.sender (the avatar); the 5-argument variant with a receiver stays closed. Roles
    // cannot bound `min_dy`, the caller sets it.
    allowErc20Approve([USDC, USDG], [curveUsdgUsdcPool]),
    allow.mainnet.curve.usdgUsdcPool["exchange(int128,int128,uint256,uint256)"](
      0,
      1
    ),
    allow.mainnet.curve.usdgUsdcPool["exchange(int128,int128,uint256,uint256)"](
      1,
      0
    ),

    // Morpho Vault - kpk USDC Yield RWA
    allowErc20Approve([USDC], [morpho.kpkUsdcYieldRWA]),
    {
      ...allow.mainnet.morpho.vault.deposit(undefined, c.avatar),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },
    {
      ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },
    {
      ...allow.mainnet.morpho.vault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },

    // Morpho Vault - kpk USDC Yield v2 / kpk USDC Yield RWA / YO Ecosystem - Force
    // deallocate (unlock liquidity across the vault's underlying markets before a
    // withdrawal) - onBehalf pinned to the avatar Safe
    {
      ...allow.mainnet.morpho.vault.forceDeallocate(
        undefined,
        undefined,
        undefined,
        c.avatar
      ),
      targetAddress: morpho.kpkUsdcYieldV2,
    },
    {
      ...allow.mainnet.morpho.vault.forceDeallocate(
        undefined,
        undefined,
        undefined,
        c.avatar
      ),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },
    {
      ...allow.mainnet.morpho.vault.forceDeallocate(
        undefined,
        undefined,
        undefined,
        c.avatar
      ),
      targetAddress: morpho.kpkYoEcosystem,
    },

    // yoUSD Edge (YO Protocol, USDC) - oracle-priced ERC-4626 with an async exit: the `yo_vault`
    // supply position kind of the carry-trade manager. Deposit for the avatar; exit through
    // `requestRedeem` with receiver and owner pinned to the avatar (the USDC is pushed to the
    // avatar, at once or when YO fulfils). Not scoped: `redeem` (an alias of `requestRedeem` the
    // manager never sends; EXIT and MANAGER hold it), `withdraw` (always reverts), `mint`,
    // `cancelRedeem`, share `transfer` / `approve`. Same legs as the YO XAUt CTM (#292).
    // Hand-scoped, defi-kit has no action for this vault.
    allowErc20Approve([USDC], [yo.usdEdge]),
    allow.mainnet.yo.edgeVault.deposit(undefined, c.avatar),
    allow.mainnet.yo.edgeVault.requestRedeem(undefined, c.avatar, c.avatar),
  ] satisfies PermissionList
