import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { USDT as USDT_AVAX } from "@/addresses/avax"
import { morpho, USDT } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
} from "../../../addresses"
import { Parameters } from "../../../parameters"

// USDT Alpha, Ethereum. MANAGER venue set (Sisyphos, 19 Dec 2026):
//   - Aave v3 Core lending           (main buffer)
//   - Aave v4 Core + Prime lending   (back-up buffer)
//   - Spark Savings USDT (spUSDT)
//   - Merkl claim
//   - Across bridge, USDT to Avalanche only
//   - Morpho vaults KPK USDT Prime and KPK USDT Yield (added 29 Dec 2026)
// Supply / withdraw only: no borrowing, no leverage. Every other Morpho vault or market is out of
// scope.
//
// One function per venue so a new venue is one added function and one added line in the list at the
// bottom.

// Aave v3 Core - USDT supply / withdraw on the Pool, for the avatar only. No borrow, no collateral
// toggle, no other asset, so every position stays inside what the NAV registers.
const aaveV3 = () => [
  allowErc20Approve([USDT], [contracts.mainnet.aaveV3.poolCoreV3]),
  allow.mainnet.aaveV3.poolCoreV3.supply(USDT, undefined, c.avatar),
  allow.mainnet.aaveV3.poolCoreV3.withdraw(USDT, undefined, c.avatar),
]

// Aave v4 is not in defi-kit, hence hand-scoped (same pattern as usd-alpha-fund). USDT supply /
// withdraw, reserve pinned by id, for the avatar only:
//   - Core Hub  -> Main Spoke reserve 8
//   - Prime Hub -> Bluechip Spoke reserve 5
// No borrow. No `setUsingAsCollateral`: plain lending does not need the collateral flag (supply
// and withdraw work with it off), and with no borrow there is nothing to collateralise; leaving
// it out keeps the account unable to create a debt position or liquidation exposure.
const aaveV4 = () => [
  allowErc20Approve([USDT], [contracts.mainnet.aaveV4.mainSpoke]),
  allow.mainnet.aaveV4.mainSpoke.supply(main.usdtCore, undefined, c.avatar),
  allow.mainnet.aaveV4.mainSpoke.withdraw(main.usdtCore, undefined, c.avatar),

  allowErc20Approve([USDT], [contracts.mainnet.aaveV4.bluechipSpoke]),
  allow.mainnet.aaveV4.bluechipSpoke.supply(
    bluechip.usdtPrime,
    undefined,
    c.avatar
  ),
  allow.mainnet.aaveV4.bluechipSpoke.withdraw(
    bluechip.usdtPrime,
    undefined,
    c.avatar
  ),
]

// Spark Savings USDT (spUSDT 0xe2e7a17dFf93280dec073C995595155283e3C372, ERC-4626, asset USDT).
// Not in DeFi-Kit as an action: the generic ERC-4626 selectors (Morpho vault ABI) with a
// targetAddress override, the same pattern as the other ERC-4626 vaults in this repo. Shares and
// assets go to / come from the avatar only. The referral overloads
// (`deposit(uint256,address,uint16)`, `mint(uint256,address,uint16)`) are not granted.
const spUsdt = contracts.mainnet.spark.spUsdt
const sparkSavingsUsdt = () => [
  allowErc20Approve([USDT], [spUsdt]),
  {
    ...allow.mainnet.morpho.vault.deposit(undefined, c.avatar),
    targetAddress: spUsdt,
  },
  {
    ...allow.mainnet.morpho.vault.mint(undefined, c.avatar),
    targetAddress: spUsdt,
  },
  {
    ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
    targetAddress: spUsdt,
  },
  {
    ...allow.mainnet.morpho.vault.redeem(undefined, c.avatar, c.avatar),
    targetAddress: spUsdt,
  },
]

// Morpho VaultV2 - KPK USDT Prime (0x870F...C8A8) and KPK USDT Yield (0x9812...f00a), asset USDT:
// deposit for the avatar, withdraw / redeem with receiver and owner pinned to the avatar. Same
// scope as KPK USDT Yield on usd-alpha-fund, without `forceDeallocate` (and without `mint`).
const morphoUsdtVaults = () =>
  [morpho.kpkUsdtPrimeV2, morpho.kpkUsdtYield].flatMap((vault) => [
    ...allowErc20Approve([USDT], [vault]),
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
  ])

// Merkl - claim for the avatar only (Aave v4 / Spark USDT campaign rewards). `users` is pinned to
// the avatar (rewards always land in the Portfolio Safe); `tokens` is left open, as in the
// Avalanche role (#316): campaign reward tokens differ (USDT, AAVE, ...) and pinning to USDT would
// silently stop other rewards from being claimed. An unwanted token can only arrive in the avatar,
// and anyone can already trigger a claim for any user on the Distributor.
const merkl = (parameters: Parameters) => [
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
]

// Across - USDT bridge to Avalanche only (the 70/30 split and redemption buffer), recipient and
// depositor the avatar (the Portfolio Safe has the same address on Avalanche). Only the bytes32
// `deposit` (0xad5425c6) on the Ethereum SpokePool 0x5c7BCd6E7De5423a257D81B442095A1a6ced35C5; no
// `depositV3`, `depositNow`, `multicall` or speed-up. Pinned: depositor, recipient, inputToken
// (USDT), outputToken (USDt on Avalanche), destinationChainId 43114, empty message. Free, as in
// eth-alpha-fund: the amounts (no cap), `exclusiveRelayer`, `quoteTimestamp`, `fillDeadline` and
// `exclusivityParameter` (set per quote by the Across API; the contract bounds the two times).
// Residual risk, same as eth-alpha-fund: a MANAGER key can send an absurdly low `outputAmount`;
// Roles cannot bound it. No claim of any kind is granted: fills are delivered by relayers
// straight to the recipient, there is no recipient-side claim.
const bytes32 = (address: `0x${string}`) =>
  `0x${address.slice(2).padStart(64, "0")}` as const
const across = (parameters: Parameters) => [
  allowErc20Approve([USDT], [contracts.mainnet.across.spokePoolV2]),
  allow.mainnet.across.spokePoolV2.deposit(
    bytes32(parameters.avatar), // depositor
    bytes32(parameters.avatar), // recipient
    bytes32(USDT), // inputToken
    bytes32(USDT_AVAX), // outputToken
    undefined, // inputAmount
    undefined, // outputAmount
    43114, // destinationChainId: Avalanche
    undefined, // exclusiveRelayer
    undefined, // quoteTimestamp
    undefined, // fillDeadline
    undefined, // exclusivityParameter
    "0x" // message
  ),
]

export default (parameters: Parameters) =>
  [
    ...aaveV3(),
    ...aaveV4(),
    ...sparkSavingsUsdt(),
    ...merkl(parameters),
    ...across(parameters),
    ...morphoUsdtVaults(),
  ] satisfies PermissionList
