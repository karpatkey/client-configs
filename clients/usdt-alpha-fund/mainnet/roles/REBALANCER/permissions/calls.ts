import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho, USDT } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4BluechipReserve, aaveV4MainReserve } from "../../../addresses"
import { Parameters } from "../../../parameters"

const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke

// Morpho VaultV2 - KPK USDT Prime and KPK USDT Yield, asset USDT
const morphoUsdtVaults = [morpho.kpkUsdtPrimeV2, morpho.kpkUsdtYield]

// USDT Alpha, Ethereum. REBALANCER (oiv_rebalancing, base asset USDT, no swaps): moves USDT between
// Aave v3 Core, the two Aave v4 USDT reserves and the two KPK Morpho USDT vaults, for the avatar
// only. Same calls as the Aave and Morpho legs of MANAGER on the Exec modifier (every Sub call also has to pass it). The rebalancer
// never enables collateral (no debt), borrows, repays or claims rewards, so none of that is scoped.
export default (parameters: Parameters) =>
  [
    allowErc20Approve(
      [USDT],
      [poolCoreV3, mainSpoke, bluechipSpoke, ...morphoUsdtVaults]
    ),

    // Aave v3 Core - USDT supply / withdraw
    allow.mainnet.aaveV3.poolCoreV3.supply(USDT, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(USDT, undefined, c.avatar),

    // Aave v4 Main Spoke reserve 8 (USDT, Core Hub), onBehalfOf pinned to the avatar
    allow.mainnet.aaveV4.mainSpoke.supply(
      aaveV4MainReserve.usdtCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.mainSpoke.withdraw(
      aaveV4MainReserve.usdtCore,
      undefined,
      c.avatar
    ),

    // Aave v4 Bluechip Spoke reserve 5 (USDT, Prime Hub), onBehalfOf pinned to the avatar
    allow.mainnet.aaveV4.bluechipSpoke.supply(
      aaveV4BluechipReserve.usdtPrime,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.withdraw(
      aaveV4BluechipReserve.usdtPrime,
      undefined,
      c.avatar
    ),

    // Morpho vaults - deposit for the avatar, withdraw / redeem with receiver and owner pinned to
    // the avatar. No mint, no forceDeallocate.
    ...morphoUsdtVaults.flatMap((vault) => [
      {
        ...allow.mainnet.morpho.vault.deposit(undefined, c.avatar),
        targetAddress: vault,
      },
      {
        ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
        targetAddress: vault,
      },
      {
        ...allow.mainnet.morpho.vault.redeem(undefined, c.avatar, c.avatar),
        targetAddress: vault,
      },
    ]),
  ] satisfies PermissionList
