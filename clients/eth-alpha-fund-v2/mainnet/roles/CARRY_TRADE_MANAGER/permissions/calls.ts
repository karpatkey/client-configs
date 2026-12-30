import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import {
  compoundV3,
  DAI,
  morpho,
  USDC,
  USDG,
  USDS,
  weETH,
  WETH,
  wstETH,
} from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
} from "../../../addresses"
import { Parameters } from "../../../parameters"

const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const litePsmUsdc = contracts.mainnet.spark.litePsmUsdcA
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const poolPrimeV3 = contracts.mainnet.aaveV3.poolPrimeV3
const sparkPool = contracts.mainnet.spark.poolV3
const usdsPsmWrapper = contracts.mainnet.spark.UsdsPsmWrapper

// The kpk-agents carry-trade manager for this fund, on its own signer: wstETH / weETH collateral,
// stablecoin debt, the borrowed stablecoin turned into USDC and deployed into the KPK USDC vaults.
// Venues: Aave v4 Main and Bluechip Spokes, Aave v3 Core and Prime, Spark, Compound v3 cUSDCv3
// and ciUSDCv3, three Morpho Blue markets (_actions.ts). Only the calls the manager signs:
// collateral can only be turned on, no stablecoin supply on Aave or Spark, no other reserve or
// market, nothing on behalf of or to a third party.
// WETH debt (CTM WETH, prepared with PUR 3, unused until needed): the same collateral against
// WETH on Aave v3 Core / Prime, Spark, the Aave v4 Main Spoke (WETH Core line) and Compound v3
// cWETHv3, with E-mode 0 / 1, the borrowed WETH deployed into kpk ETH Yield v2.
// Every call passes through Exec Roles MANAGER, which must allow it too.

const mainCollateral = c.or(main.wstethCore, main.weethCore)
// WETH (0) is borrow / repay only, never supplied (CTM WETH)
const mainDebt = c.or(main.usdcCore, main.usdgCore, main.wethCore)
const bluechipDebt = c.or(
  bluechip.usdcPrime,
  bluechip.usdcCore,
  bluechip.usdgCore
)

export default (parameters: Parameters) =>
  [
    // Aave v3 Core Market (venue_kind: aave_v3) - wstETH / weETH collateral: supply for the
    // avatar, enable as collateral (only ever `true`), withdraw to the avatar. The Pool pulls the
    // LST on supply, hence the approval. Hand-scoped rather than defi-kit's aave_v3.deposit,
    // which would also let the role disable the collateral and claim rewards.
    allowErc20Approve([wstETH, weETH], [poolCoreV3]),
    allow.mainnet.aaveV3.poolCoreV3.setUserUseReserveAsCollateral(
      c.or(wstETH, weETH),
      true
    ),
    allow.mainnet.aaveV3.poolCoreV3.supply(
      c.or(wstETH, weETH),
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(
      c.or(wstETH, weETH),
      undefined,
      c.avatar
    ),

    // Aave v3 Prime Market (venue_kind: aave_v3) - wstETH collateral (weETH is not listed):
    // same shape as Core. USDC borrow / repay is in _actions.ts.
    allowErc20Approve([wstETH], [poolPrimeV3]),
    allow.mainnet.aaveV3.poolPrimeV3.setUserUseReserveAsCollateral(
      wstETH,
      true
    ),
    allow.mainnet.aaveV3.poolPrimeV3.supply(wstETH, undefined, c.avatar),
    allow.mainnet.aaveV3.poolPrimeV3.withdraw(wstETH, undefined, c.avatar),

    // Aave v4 Bluechip Spoke - The Spoke pulls the asset on supply (wstETH) and on repay (USDC,
    // USDG), hence the approvals. No weETH reserve on this Spoke.
    allowErc20Approve([wstETH, USDC, USDG], [bluechipSpoke]),

    // Aave v4 Bluechip Spoke - wstETH collateral (reserve 3, Prime Hub): supply, enable as
    // collateral (only ever `true`), withdraw for a redemption or the unwind
    allow.mainnet.aaveV4.bluechipSpoke.setUsingAsCollateral(
      bluechip.wstethPrime,
      true,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.supply(
      bluechip.wstethPrime,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.withdraw(
      bluechip.wstethPrime,
      undefined,
      c.avatar
    ),

    // Aave v4 Bluechip Spoke - Borrow / repay the USDC Prime (4), USDC Core (7) and USDG Core
    // (11) lines
    allow.mainnet.aaveV4.bluechipSpoke.borrow(
      bluechipDebt,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.repay(bluechipDebt, undefined, c.avatar),

    // Aave v4 Main Spoke - The Spoke pulls the asset on supply (wstETH, weETH) and on repay
    // (USDC, USDG, WETH), hence the approvals.
    allowErc20Approve([wstETH, weETH, USDC, USDG, WETH], [mainSpoke]),

    // Aave v4 Main Spoke - wstETH (1) / weETH (2) collateral, Core Hub: supply, enable as
    // collateral (only ever `true`), withdraw for a redemption or the unwind
    allow.mainnet.aaveV4.mainSpoke.setUsingAsCollateral(
      mainCollateral,
      true,
      c.avatar
    ),
    allow.mainnet.aaveV4.mainSpoke.supply(mainCollateral, undefined, c.avatar),
    allow.mainnet.aaveV4.mainSpoke.withdraw(
      mainCollateral,
      undefined,
      c.avatar
    ),

    // Aave v4 Main Spoke - Borrow / repay the USDC (7), USDG (11) and WETH (0, CTM WETH) Core
    // Hub lines
    allow.mainnet.aaveV4.mainSpoke.borrow(mainDebt, undefined, c.avatar),
    allow.mainnet.aaveV4.mainSpoke.repay(mainDebt, undefined, c.avatar),

    // Compound v3 - Institutional Market (ciUSDCv3): wstETH collateral, USDC debt (weETH is not
    // listed there). supply / withdraw(asset, amount) always act for msg.sender, the avatar:
    // supply wstETH adds collateral and supply USDC repays; withdraw wstETH removes collateral
    // and withdraw USDC borrows. The Comet pulls the asset from the caller, hence the approvals.
    // No To / From variants, allow / allowBySig, transfers or buyCollateral.
    allowErc20Approve([wstETH, USDC], [compoundV3.ciUSDCv3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, USDC)),
      targetAddress: compoundV3.ciUSDCv3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, USDC)),
      targetAddress: compoundV3.ciUSDCv3,
    },

    // Compound v3 - USDC Market (cUSDCv3): wstETH / weETH collateral, USDC debt. Same shape as
    // ciUSDCv3.
    allowErc20Approve(
      [wstETH, weETH, USDC],
      [contracts.mainnet.compoundV3.cUsdcV3]
    ),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, weETH, USDC)),
      targetAddress: contracts.mainnet.compoundV3.cUsdcV3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH, USDC)),
      targetAddress: contracts.mainnet.compoundV3.cUsdcV3,
    },

    // Compound v3 - WETH Market (cWETHv3, base WETH): wstETH / weETH collateral, WETH debt
    // (CTM WETH). Same shape as cUSDCv3: supply LST adds collateral and supply WETH repays;
    // withdraw LST removes collateral and withdraw WETH borrows. Always for msg.sender, the
    // avatar.
    allowErc20Approve(
      [wstETH, weETH, WETH],
      [contracts.mainnet.compoundV3.cWethV3]
    ),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, weETH, WETH)),
      targetAddress: contracts.mainnet.compoundV3.cWethV3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH, WETH)),
      targetAddress: contracts.mainnet.compoundV3.cWethV3,
    },

    // Aave v3 Core / Prime and Spark - E-mode 0 (off) or 1 for the WETH debt (CTM WETH):
    // Core 1 "ETH correlated", Prime 1 "wstETH/WETH", Spark 1 "ETH". Explicit c.eq on both:
    // a bare literal 0 produces no condition. The E-mode is per account, so it applies to the
    // whole avatar position on that Pool, MANAGER's included.
    allow.mainnet.aaveV3.poolCoreV3.setUserEMode(c.or(c.eq(0), c.eq(1))),
    allow.mainnet.aaveV3.poolPrimeV3.setUserEMode(c.or(c.eq(0), c.eq(1))),
    allow.mainnet.spark.poolV3.setUserEMode(c.or(c.eq(0), c.eq(1))),

    // Morpho Vaults - kpk ETH Yield v2 (CTM WETH) / kpk USDC Yield v2 / kpk USDC Yield RWA -
    // Force deallocate (unlock liquidity across the vault's underlying markets before a
    // withdrawal), onBehalf pinned to the avatar. Not on Prime v2, as in wbtc-carry-fund.
    ...[
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ].map((vault) => ({
      ...allow.mainnet.morpho.vault.forceDeallocate(
        undefined,
        undefined,
        undefined,
        c.avatar
      ),
      targetAddress: vault,
    })),

    // Sky - LitePSM DAI <-> USDC (tin / tout 0): sellGem pulls USDC and pays DAI, buyGem pulls
    // DAI and pays USDC; `usr` (the receiver) pinned to the avatar. Turns borrowed DAI into USDC
    // and back for the repay. The *NoFee variants stay closed (whitelisted callers only).
    allowErc20Approve([DAI, USDC], [litePsmUsdc]),
    allow.mainnet.spark.litePsmUsdcA.buyGem(c.avatar),
    allow.mainnet.spark.litePsmUsdcA.sellGem(c.avatar),

    // Sky - UsdsPsmWrapper USDS <-> USDC (over the same LitePSM): sellGem pulls USDC and pays
    // USDS, buyGem pulls USDS and pays USDC; `usr` pinned to the avatar.
    allowErc20Approve([USDC, USDS], [usdsPsmWrapper]),
    allow.mainnet.spark.UsdsPsmWrapper.buyGem(c.avatar),
    allow.mainnet.spark.UsdsPsmWrapper.sellGem(c.avatar),

    // Spark (venue_kind: spark) - wstETH / weETH collateral: supply for the avatar, enable as
    // collateral (only ever `true`), withdraw to the avatar, with the approval. Hand-scoped
    // rather than defi-kit's spark.deposit, which would also let the role disable the
    // collateral. Borrow / repay DAI, USDC and USDS is in _actions.ts.
    allowErc20Approve([wstETH, weETH], [sparkPool]),
    allow.mainnet.spark.poolV3.setUserUseReserveAsCollateral(
      c.or(wstETH, weETH),
      true
    ),
    allow.mainnet.spark.poolV3.supply(c.or(wstETH, weETH), undefined, c.avatar),
    allow.mainnet.spark.poolV3.withdraw(
      c.or(wstETH, weETH),
      undefined,
      c.avatar
    ),
  ] satisfies PermissionList
