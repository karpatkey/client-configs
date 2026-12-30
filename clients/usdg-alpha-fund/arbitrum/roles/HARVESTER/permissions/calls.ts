import { id } from "ethers"
import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { ARB, cowSwap, USDG } from "@/addresses/arb1"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// GPv2 balance marker for plain ERC20 balances. Pinned on both legs so an order can never pull from
// or pay into a Balancer Vault internal balance, which the NAV does not see.
const ERC20_BALANCE = id("erc20")

// HARVESTER sits on the Sub Roles Modifier and runs through the Exec Roles MANAGER, so every
// entry here is repeated in MANAGER as its parent permission.
export default (parameters: Parameters) =>
  [
    // CowSwap - sell the ARB claimed from Merkl for USDG, one way: ARB approval to the GPv2 vault
    // relayer, presign through the CowswapOrderSigner by delegatecall with receiver = avatar and
    // feeAmountBP <= 0, and unsign. Tighter than MANAGER: both balance markers are pinned to ERC20.
    allowErc20Approve([ARB], [cowSwap.gpv2VaultRelayer]),
    allow.arbitrumOne.cowSwap.orderSigner.signOrder(
      {
        sellToken: ARB,
        buyToken: USDG,
        receiver: c.avatar,
        sellTokenBalance: ERC20_BALANCE,
        buyTokenBalance: ERC20_BALANCE,
      },
      undefined,
      c.lte(0),
      { delegatecall: true }
    ),
    allow.arbitrumOne.cowSwap.orderSigner.unsignOrder(undefined, {
      delegatecall: true,
    }),

    // Merkl - claim the incentives of the Morpho vault campaigns. `users` is pinned to the avatar
    // Safe; `tokens`/`amounts`/`proofs` stay open because the merkle proof binds them.
    allow.arbitrumOne.merkl.angleDistributor.claim(
      c.or(
        [parameters.avatar],
        [parameters.avatar, parameters.avatar],
        [parameters.avatar, parameters.avatar, parameters.avatar]
      )
    ),
  ] satisfies PermissionList
