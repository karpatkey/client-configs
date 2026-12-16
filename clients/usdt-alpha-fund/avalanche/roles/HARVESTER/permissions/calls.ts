import { id } from "ethers"
import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USAT, USDT } from "@/addresses/avax"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// GPv2 balance marker for plain ERC20 balances. Pinned on both legs so an order can never pull from
// or pay into a Balancer Vault internal balance, which the NAV does not see.
const ERC20_BALANCE = id("erc20")

// HARVESTER sits on the Sub Roles Modifier and runs through the Exec Roles MANAGER, so every
// entry here is repeated in MANAGER calls.ts as its parent permission.
export default (parameters: Parameters) =>
  [
    // CowSwap - sell the USAT claimed from Merkl for USDt, one way. Same shape as defi-kit
    // `cowswap.swap({ sell: [USAT], buy: [USDT] })`, which has no Avalanche build: USAT
    // approval to the GPv2 vault relayer, presign through the KPK CowswapOrderSigner by
    // delegatecall with receiver = avatar and feeAmountBP <= 0 (fee at most 1 wei), and unsign.
    // Tighter than defi-kit: both balance markers are pinned to ERC20.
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

    // Merkl - claim the USAT incentive on the Aave v4 USDt supply. `users` is pinned to the
    // avatar Safe so the role can never claim to a third party; `tokens`/`amounts`/`proofs`
    // stay open because the merkle proof binds them. One `c.or` branch per array length.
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
