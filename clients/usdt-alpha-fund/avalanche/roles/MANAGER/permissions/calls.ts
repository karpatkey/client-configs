import { id } from "ethers"
import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USAT, USDT } from "@/addresses/avax"
import { USDT as USDT_ETH } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { aaveV4MainReserve as main } from "../../../addresses"
import { Parameters } from "../../../parameters"

// GPv2 balance marker for plain ERC20 balances. Pinned on both legs so an order can never pull from
// or pay into a Balancer Vault internal balance, which the NAV does not see.
const ERC20_BALANCE = id("erc20")

// Left-padded bytes32 form of an address (Across `deposit` takes bytes32 addresses). Not `cast
// to-bytes32`, which right-pads.
const bytes32 = (address: `0x${string}`) =>
  `0x${address.slice(2).padStart(64, "0")}` as const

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

    // Across - bridge USDt to Ethereum only (redemption buffer back to the main chain). Only the
    // bytes32 `deposit` (0xad5425c6) on the Avalanche SpokePool; no `depositV3`, `depositNow`,
    // `multicall` or speed-up. Pinned: depositor and recipient = the avatar (the Portfolio Safe has
    // the same address on Ethereum), inputToken = USDt, outputToken = USDT on Ethereum,
    // destinationChainId = 1, empty message. Free, as in eth-alpha-fund: the amounts (no cap),
    // `exclusiveRelayer`, `quoteTimestamp`, `fillDeadline` and `exclusivityParameter` (set per
    // quote by the Across API; the contract bounds the two times). Residual risk, same as
    // eth-alpha-fund: a MANAGER key can send an absurdly low `outputAmount`; Roles cannot bound
    // it. No claim of any kind is granted: fills are delivered by relayers straight to the
    // recipient, there is no recipient-side claim.
    allowErc20Approve([USDT], [contracts.avalanche.across.spokePool]),
    allow.avalanche.across.spokePool.deposit(
      bytes32(parameters.avatar), // depositor
      bytes32(parameters.avatar), // recipient
      bytes32(USDT), // inputToken
      bytes32(USDT_ETH), // outputToken
      undefined, // inputAmount
      undefined, // outputAmount
      1, // destinationChainId: Ethereum
      undefined, // exclusiveRelayer
      undefined, // quoteTimestamp
      undefined, // fillDeadline
      undefined, // exclusivityParameter
      "0x" // message
    ),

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
