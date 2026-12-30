import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho, USDC, USDT, XAUt } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4GoldReserve as reserve } from "../../../addresses"
import { Parameters } from "../../../parameters"

const goldSpoke = contracts.mainnet.aaveV4.goldSpoke
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3

// Gold Spoke debt the manager may take: USDC (1) and USDT (7), both on the Core Hub, same as
// MANAGER. USDT added for the switch from USDC to USDT borrowing (14 Dec); USDC stays while the
// position moves over.
const goldDebt = c.or(reserve.usdcCore, reserve.usdtCore)

// The USDC vaults the carry-trade manager deposits into and withdraws from. The KPK-curated YO
// Ecosystem Vault is not here (out of scope for this role; MANAGER keeps it).
const usdcVaults = [morpho.kpkUsdcYieldV2, morpho.kpkUsdcYieldRWA]

// The kpk-agents carry-trade manager for this fund, on its own signer (Sub Roles modifier,
// calling through MANAGER on the Exec modifier). It runs the whole loop on both venues, always
// for the avatar: XAUt collateral (supply, enable as collateral, withdraw), USDC and USDT debt
// on Aave v3 Core (borrow / repay, in `_actions.ts`) and on the Aave v4 Gold Spoke
// (borrow / repay), the borrowed USDC deposited into and withdrawn from kpk USDC Yield v2 and
// kpk USDC Yield RWA, the borrowed USDT deposited into and withdrawn from KPK USDT Yield, the CoW swaps between XAUt, USDC and USDT (all pairs) and the Merkl claim.
// Not scoped:
// the eMode switch (MANAGER sets category 43), USDC supply on Aave, the Gold Spoke user refresh
// calls (the Spoke refreshes both inside borrow, withdraw and setUsingAsCollateral; MANAGER keeps
// them), position managers, multicall, permitReserve, liquidationCall, `mint` / `redeem` /
// `forceDeallocate` on the USDC vaults, yoUSD Edge, the YO Ecosystem Vault (out of scope for this role).
export default (parameters: Parameters) =>
  [
    // Aave v3 Core Market - XAUt collateral: supply for the avatar, enable as collateral (only
    // ever `true`), withdraw to the avatar. The Pool pulls XAUt on supply, hence the approval.
    // Hand-scoped rather than defi-kit's aave_v3.deposit, which would also let the role disable
    // XAUt as collateral and claim rewards. The USDC and USDT debt (borrow, repay and the
    // approvals to the Pool) is in `_actions.ts`.
    // XAUt is also approved to the Aave v4 Gold Spoke, which pulls it on supply.
    allowErc20Approve([XAUt], [poolCoreV3, goldSpoke]),
    allow.mainnet.aaveV3.poolCoreV3.setUserUseReserveAsCollateral(XAUt, true),
    allow.mainnet.aaveV3.poolCoreV3.supply(XAUt, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(XAUt, undefined, c.avatar),

    // Aave v4 Gold Spoke - The Spoke pulls USDC and USDT on repay, hence the approvals (spender =
    // the Spoke only; amount open so a reset to 0, which USDT needs, works).
    allowErc20Approve([USDC, USDT], [goldSpoke]),

    // Aave v4 Gold Spoke - XAUt as collateral only (reserve 0, Core Hub), onBehalfOf pinned to
    // the avatar Safe. Enable as collateral only ever `true`.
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

    // Aave v4 Gold Spoke - Borrow / repay USDC (1) and USDT (7) only, for the avatar. No
    // stablecoin can be supplied and no other reserve (incl. XAUt) can be borrowed.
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

    // Morpho Vault - KPK USDT Yield (VaultV2, asset USDT, 18-dec shares): the borrowed USDT is
    // deposited here. Approve (amount open, so a reset to 0 works: USDT only accepts a new
    // non-zero allowance from 0), deposit and mint for the avatar, withdraw and redeem with
    // receiver and owner both the avatar. Same as MANAGER. Hand-scoped because defi-kit's
    // morphoVaults does not know this vault; `forceDeallocate` is not scoped for it.
    allowErc20Approve([USDT], [morpho.kpkUsdtYield]),
    {
      ...allow.mainnet.morpho.vault.deposit(undefined, c.avatar),
      targetAddress: morpho.kpkUsdtYield,
    },
    {
      ...allow.mainnet.morpho.vault.mint(undefined, c.avatar),
      targetAddress: morpho.kpkUsdtYield,
    },
    {
      ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: morpho.kpkUsdtYield,
    },
    {
      ...allow.mainnet.morpho.vault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: morpho.kpkUsdtYield,
    },

    // Merkl - Claim incentives accrued by the avatar. `users` is pinned to the avatar Safe so
    // the role can never claim to a third party; `tokens`/`amounts`/`proofs` stay open because
    // the merkle proof binds them. One `c.or` branch per array length: arity == number of
    // reward tokens settled in a single claim. Same as MANAGER.
    allow.mainnet.merkl.angleDistributor.claim(
      c.or(
        [parameters.avatar],
        [parameters.avatar, parameters.avatar],
        [parameters.avatar, parameters.avatar, parameters.avatar],
        [
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
        ],
        [
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
          parameters.avatar,
        ]
      )
    ),
  ] satisfies PermissionList
