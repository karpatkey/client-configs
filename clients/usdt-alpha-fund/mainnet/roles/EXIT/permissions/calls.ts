import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho, USDT } from "@/addresses/eth"
import { PermissionList } from "@/types"
import { aaveV4BluechipReserve, aaveV4MainReserve } from "../../../addresses"
import { Parameters } from "../../../parameters"

// USDT Alpha, Ethereum. EXIT (position_exit, one row per venue): withdraw only, into the avatar Safe.
// No approve, no supply, nothing that can put funds into a venue.
export default (parameters: Parameters) =>
  [
    // Aave v3 Core - withdraw USDT to the avatar
    allow.mainnet.aaveV3.poolCoreV3.withdraw(USDT, undefined, c.avatar),

    // Aave v4 - withdraw USDT from the two pinned reserves (Main Spoke reserve 8, Bluechip Spoke
    // reserve 5), onBehalfOf pinned to the avatar. The Spoke pays the caller (the avatar).
    allow.mainnet.aaveV4.mainSpoke.withdraw(
      aaveV4MainReserve.usdtCore,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.withdraw(
      aaveV4BluechipReserve.usdtPrime,
      undefined,
      c.avatar
    ),

    // Morpho VaultV2 (KPK USDT Prime and KPK USDT Yield) - withdraw / redeem only, receiver and
    // owner pinned to the avatar
    ...[morpho.kpkUsdtPrimeV2, morpho.kpkUsdtYield].flatMap((vault) => [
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
