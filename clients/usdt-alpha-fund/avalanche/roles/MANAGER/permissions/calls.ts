import { id } from "ethers"
import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USAT, USDT } from "@/addresses/avax"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4MainReserve as main } from "../../../addresses"
import { Parameters } from "../../../parameters"

// GPv2 balance marker for plain ERC20 balances. Pinned on both legs so an order can never pull from
// or pay into a Balancer Vault internal balance, which the NAV does not see.
const ERC20_BALANCE = id("erc20")

// Aave is USDt-only: supply and withdraw for the avatar, no borrow, no collateral toggle and no
// other asset, so every Aave position stays inside what the NAV registers. defi-kit has no
// Avalanche build, hence hand-scoped with the same shape as its Aave and CowSwap actions.
export default (parameters: Parameters) =>
  [
    // Aave v3 - USDt supply / withdraw on the Pool, for the avatar only
    allowErc20Approve([USDT], [contracts.avalanche.aaveV3.poolV3]),
    allow.avalanche.aaveV3.poolV3.supply(USDT, undefined, c.avatar),
    allow.avalanche.aaveV3.poolV3.withdraw(USDT, undefined, c.avatar),

    // Aave v4 - USDt supply / withdraw on the Main Spoke, reserve pinned by id, for the avatar
    // only (the Merkl USAT campaign pays on this reserve)
    allowErc20Approve([USDT], [contracts.avalanche.aaveV4.mainSpoke]),
    allow.avalanche.aaveV4.mainSpoke.supply(main.usdtCore, undefined, c.avatar),
    allow.avalanche.aaveV4.mainSpoke.withdraw(
      main.usdtCore,
      undefined,
      c.avatar
    ),

    // CowSwap - USAT -> USDt, one way. Also the parent permission for the HARVESTER sub-role.
    allowErc20Approve([USAT], [contracts.avalanche.cowSwap.gpv2VaultRelayer]),
    allow.avalanche.cowSwap.orderSigner.signOrder(
      {
        sellToken: USAT,
        buyToken: USDT,
        receiver: c.avatar,
        sellTokenBalance: ERC20_BALANCE,
        buyTokenBalance: ERC20_BALANCE,
      },
      undefined,
      c.lte(0),
      { delegatecall: true }
    ),
    allow.avalanche.cowSwap.orderSigner.unsignOrder(undefined, {
      delegatecall: true,
    }),

    // Merkl - claim for the avatar only. Also the parent permission for the HARVESTER sub-role.
    allow.avalanche.merkl.angleDistributor.claim(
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
