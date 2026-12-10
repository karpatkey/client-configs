import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho, USDC, XAUt } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4GoldReserve as reserve } from "../../../addresses"
import { Parameters } from "../../../parameters"

const goldSpoke = contracts.mainnet.aaveV4.goldSpoke

// The USDC vaults the carry-trade manager deposits into and withdraws from. The KPK-curated YO
// Ecosystem Vault is not here (out of scope for this role; MANAGER keeps it).
const usdcVaults = [morpho.kpkUsdcYieldV2, morpho.kpkUsdcYieldRWA]

// The kpk-agents carry-trade manager for this fund, on its own signer (Sub Roles modifier,
// calling through MANAGER on the Exec modifier). Four verbs only: deposit, withdraw, swap and
// claim. No borrow and no repay (decided 10 Dec 2026): the debt leg stays with MANAGER and the
// HF_KEEPER / EXIT roles.
//
// - Deposit / withdraw XAUt collateral on the Aave v4 Gold Spoke (reserve 0, Core Hub): supply,
//   enable as collateral (only ever `true`) and withdraw, always for the avatar.
// - Deposit / withdraw USDC on kpk USDC Yield v2 and kpk USDC Yield RWA for the avatar.
// - Swap: XAUt <-> USDC and USDC <-> USDT through CoW (`_actions.ts`, receiver = avatar).
// - Claim: Merkl claim with `users` pinned to the avatar.
// Not scoped: Aave v3, borrow / repay / approve of USDC and USDT to the Spoke, the user refresh
// calls, position managers, multicall, permitReserve, liquidationCall, `redeem`, `mint` and
// `forceDeallocate` on the vaults, yoUSD Edge, the YO Ecosystem Vault.
export default (parameters: Parameters) =>
  [
    // Aave v4 Gold Spoke - The Spoke pulls XAUt on supply, hence the approval (spender = the
    // Spoke only; amount open so a reset to 0 works).
    allowErc20Approve([XAUt], [goldSpoke]),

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
