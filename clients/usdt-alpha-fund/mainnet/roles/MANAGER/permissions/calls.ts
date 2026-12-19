import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USDT } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4MainReserve as main } from "../../../addresses"
import { Parameters } from "../../../parameters"

// USDT Alpha, Ethereum, venue set "Aave-only": supply only, no borrowing, no leverage. KPK USDT
// Yield (Morpho VaultV2 0x9812763d1a606bb8c1d5AFF439B2Bf2bf6C7f00a) is deliberately NOT included;
// see the PR description for the one-line addition. Spark Savings USDT and every other Morpho
// vault or market are also out of scope.
export default (parameters: Parameters) =>
  [
    // Aave v3 Core - USDT supply / withdraw on the Pool, for the avatar only. No borrow, no
    // collateral toggle, no other asset, so every position stays inside what the NAV registers.
    allowErc20Approve([USDT], [contracts.mainnet.aaveV3.poolCoreV3]),
    allow.mainnet.aaveV3.poolCoreV3.supply(USDT, undefined, c.avatar),
    allow.mainnet.aaveV3.poolCoreV3.withdraw(USDT, undefined, c.avatar),

    // Aave v4 - USDT supply / withdraw on the Main Spoke, Core Hub reserve pinned by id, for the
    // avatar only. Prime / Plus reserves stay closed. Aave v4 is not in defi-kit, hence
    // hand-scoped (same pattern as usd-alpha-fund).
    allowErc20Approve([USDT], [contracts.mainnet.aaveV4.mainSpoke]),
    allow.mainnet.aaveV4.mainSpoke.supply(main.usdtCore, undefined, c.avatar),
    allow.mainnet.aaveV4.mainSpoke.withdraw(main.usdtCore, undefined, c.avatar),

    // Merkl - claim for the avatar only (Aave v4 USDT campaign rewards)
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
        ]
      )
    ),
  ] satisfies PermissionList
