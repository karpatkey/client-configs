import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import {
  compoundV3,
  crvUSD,
  DAI,
  eETH,
  kyberswap,
  morpho,
  USDC,
  USDG,
  USDS,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"
import { contracts } from "@/contracts"
import {
  allowErc20Approve,
  allowEtherfiAssistedBalanceRecoveryMainnet,
  allowOriginArmWethAssistedBalanceRecoveryMainnet,
} from "@/helpers"
import { PermissionList } from "@/types"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
  etherfiWithdrawalAssistant,
  safeMigration150,
} from "../../../addresses"
import { Parameters } from "../../../parameters"

const armWeth = contracts.mainnet.origin.armWeth
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const curveUsdgUsdcPool = contracts.mainnet.curve.usdgUsdcPool

// ---------------------------------------------------------------------------------------
// Strategy 1 (core): hold wstETH / weETH, borrow USDC (or USDG), deposit into kpk USDC Yield.
//
// Aave v4 - two Spokes, every reserve pinned by id (addresses.ts), for the avatar only. The
// LSTs are collateral only and no stablecoin reserve can be supplied. A reserve listed later
// is not reachable. Closed: acting for anyone but the avatar (onBehalfOf pinned), every other
// Spoke, position managers, multicall, permitReserve, liquidationCall and admin functions.
// Aave v4 is not in defi-kit, hence hand-scoped here (same shape as cbbtc-carry-fund).
// ---------------------------------------------------------------------------------------

const mainCollateral = c.or(main.wstethCore, main.weethCore)
// WETH (0) added in PUR 3: ETH debt against the LSTs. Borrow / repay only, never supplied.
const mainDebt = c.or(main.usdcCore, main.usdgCore, main.wethCore)
const bluechipCollateral = bluechip.wstethPrime
const bluechipDebt = c.or(
  bluechip.usdcPrime,
  bluechip.usdcCore,
  bluechip.usdgCore
)

export default (parameters: Parameters) =>
  [
    // WETH - wrap / unwrap (subscriptions and redemptions settle in WETH)
    allow.mainnet.weth.withdraw(),
    allow.mainnet.weth.deposit({ send: true }),

    // ether.fi - stake ETH (or WETH via the deposit adapter) for eETH / weETH, wrap/unwrap,
    // withdraw through the v2 onchain-accounting assistant (delegatecall, addresses.ts) so each
    // Withdraw Request NFT is filed with the adapter this fund's NAV reads. Direct
    // LiquidityPool.requestWithdraw / NFT claimWithdraw are not scoped: an unfiled request drops
    // out of NAV until claimed. No eETH approval to the LiquidityPool: the assistant approves it
    // inside its own delegatecall.
    allow.mainnet.etherfi.liquidityPool["deposit()"]({ send: true }),
    {
      ...allow.mainnet.etherfi.assistant.requestWithdraw(undefined, {
        delegatecall: true,
      }),
      targetAddress: etherfiWithdrawalAssistant,
    },
    {
      ...allow.mainnet.etherfi.assistant.claimWithdraw(undefined, {
        delegatecall: true,
      }),
      targetAddress: etherfiWithdrawalAssistant,
    },
    allow.mainnet.etherfi.depositAdapter.depositETHForWeETH(undefined, {
      send: true,
    }),
    // Deposit adapter, WETH route: pulls WETH, stakes it and sends the weETH to msg.sender (the
    // avatar). Referral pinned to the avatar.
    allowErc20Approve([WETH], [contracts.mainnet.etherfi.depositAdapter]),
    allow.mainnet.etherfi.depositAdapter.depositWETHForWeETH(
      undefined,
      c.avatar
    ),
    allowErc20Approve([eETH], [contracts.mainnet.etherfi.weEth]),
    allow.mainnet.etherfi.weEth.wrap(),
    allow.mainnet.etherfi.weEth.unwrap(),
    allow.mainnet.etherfi.kingDistributor.claim(c.avatar),
    ...allowEtherfiAssistedBalanceRecoveryMainnet(),

    // Aave v4 - the Spokes pull the asset on supply (LSTs) and on repay (USDC, USDG; WETH on
    // the Main Spoke since PUR 3)
    allowErc20Approve([wstETH, weETH, USDC, USDG, WETH], [mainSpoke]),
    allowErc20Approve([wstETH, USDC, USDG], [bluechipSpoke]),

    // Aave v4 Main Spoke (Core Hub) - wstETH (1) / weETH (2) collateral; USDC (7) / USDG (11)
    // and WETH (0, PUR 3) debt. `setUsingAsCollateral` is left open in its bool so the manager can also turn it
    // off before a withdrawal.
    allow.mainnet.aaveV4.mainSpoke.supply(mainCollateral, undefined, c.avatar),
    allow.mainnet.aaveV4.mainSpoke.withdraw(
      mainCollateral,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.mainSpoke.setUsingAsCollateral(
      mainCollateral,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.mainSpoke.borrow(mainDebt, undefined, c.avatar),
    allow.mainnet.aaveV4.mainSpoke.repay(mainDebt, undefined, c.avatar),

    // Aave v4 Bluechip Spoke (Prime Hub) - wstETH (3) collateral; USDC Prime (4), USDC Core (7)
    // and USDG Core (11) debt. No WETH debt: WETH (0) on this Spoke is not borrowable (read
    // onchain 15 Dec 2026).
    allow.mainnet.aaveV4.bluechipSpoke.supply(
      bluechipCollateral,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.withdraw(
      bluechipCollateral,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.setUsingAsCollateral(
      bluechipCollateral,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.borrow(
      bluechipDebt,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.repay(bluechipDebt, undefined, c.avatar),

    // Aave v4 - refresh the avatar's own risk premium / dynamic config (permissionless for
    // self, needed after config changes to keep the borrow rate current)
    allow.mainnet.aaveV4.mainSpoke.updateUserDynamicConfig(c.avatar),
    allow.mainnet.aaveV4.mainSpoke.updateUserRiskPremium(c.avatar),
    allow.mainnet.aaveV4.bluechipSpoke.updateUserDynamicConfig(c.avatar),
    allow.mainnet.aaveV4.bluechipSpoke.updateUserRiskPremium(c.avatar),

    // Compound v3 - Institutional Market (ciUSDCv3): wstETH collateral, USDC debt (weETH is
    // not listed there). Same shape as cUSDCv3 below.
    allowErc20Approve([wstETH, USDC], [compoundV3.ciUSDCv3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, USDC)),
      targetAddress: compoundV3.ciUSDCv3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, USDC)),
      targetAddress: compoundV3.ciUSDCv3,
    },

    // Compound v3 - USDC Market (cUSDCv3): wstETH / weETH collateral, USDC debt (the
    // no-incentive best venue for strategy 1). supply / withdraw(asset, amount) always act for
    // msg.sender, the avatar: supply LST adds collateral and supply USDC repays; withdraw LST
    // removes collateral and withdraw USDC borrows. No To / From variants, allow / allowBySig,
    // transfers or buyCollateral. The Comet pulls the asset, hence the approval.
    allowErc20Approve(
      [wstETH, weETH, USDC],
      [contracts.mainnet.compoundV3.cUsdcV3]
    ),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, weETH, USDC)),
      targetAddress: contracts.mainnet.compoundV3.cUsdcV3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH, USDC)),
      targetAddress: contracts.mainnet.compoundV3.cUsdcV3,
    },

    // Compound v3 - WETH Market (cWETHv3, base WETH): wstETH / weETH collateral, WETH debt
    // (PUR 3). Same shape as cUSDCv3 above: supply LST adds collateral and supply WETH repays
    // (or lends any WETH beyond the debt); withdraw LST removes collateral and withdraw WETH
    // borrows. Always for msg.sender, the avatar. No To / From variants, allow / allowBySig,
    // transfers or buyCollateral.
    allowErc20Approve(
      [wstETH, weETH, WETH],
      [contracts.mainnet.compoundV3.cWethV3]
    ),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, weETH, WETH)),
      targetAddress: contracts.mainnet.compoundV3.cWethV3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH, WETH)),
      targetAddress: contracts.mainnet.compoundV3.cWethV3,
    },

    // Aave v3 / Spark - E-mode (PUR 3, for the WETH debt). Pinned to 0 (off) or 1:
    // - Aave v3 Core 1 "ETH correlated": wstETH / weETH collateral, WETH debt
    // - Aave v3 Prime 1 "wstETH/WETH": wstETH collateral, WETH debt
    // - Spark 1 "ETH": WETH / wstETH (weETH is not in it)
    // The other categories (Core 3, 26, ...) stay closed.
    allow.mainnet.aaveV3.poolCoreV3.setUserEMode(c.or(0, 1)),
    allow.mainnet.aaveV3.poolPrimeV3.setUserEMode(c.or(0, 1)),
    allow.mainnet.spark.poolV3.setUserEMode(c.or(0, 1)),

    // AaveV3MorphoFlashLeverage (oiv.leverage) - unwind a WETH-debt Aave v3 position in one
    // transaction (PUR 3, as in v1 / #294): flash-borrow WETH from Morpho, repay the avatar's
    // WETH debt, withdraw the LST and sell it for WETH on KyberSwap. Delegatecall only.
    // The swap pins: Kyber's router and executor, LST in, WETH out, no fee receivers, and the
    // output to the leverage contract, which repays the flash loan and returns the rest to the
    // avatar. Roles cannot compare two parameters, so a direct Kyber router call has no
    // percentage floor on its output; this contract is the only capped Kyber route.
    allow.mainnet.oiv.leverage.deleverageAavePosition(
      c.or(
        contracts.mainnet.aaveV3.poolCoreV3,
        contracts.mainnet.aaveV3.poolPrimeV3
      ),
      c.or(weETH, wstETH),
      undefined,
      // maxSwapPriceImpact (WAD): the contract's only onchain guard on the swap output. Its
      // NatSpec requires Roles to cap it. 5% for the manager (same as v1); EXIT is capped at 2%.
      c.lte(50000000000000000n),
      kyberswap.metaAggregationRouterV2,
      c.calldataMatches(
        allow.mainnet.kyberswap.metaAggregationRouterV2.swap({
          // Kyber's own executor only, no fee receivers. The input must go to the executor too
          // (srcReceivers): otherwise a caller could send up to the cap of the collateral to
          // any address.
          callTarget: kyberswap.executor,
          desc: {
            srcReceivers: [kyberswap.executor],
            srcToken: c.or(weETH, wstETH),
            dstToken: WETH,
            feeReceivers: [],
            feeAmounts: [],
            dstReceiver: contracts.mainnet.oiv.leverage,
            permit: "0x",
          },
        })
      ),
      {
        delegatecall: true,
      }
    ),

    // Curve - USDG/USDC StableSwap-NG pool (coins(0) USDG, coins(1) USDC): swap both ways, for
    // a same-transaction repay of a USDG debt. The 4-argument `exchange` pays msg.sender (the
    // avatar); the 5-argument variant with a receiver stays closed. Roles cannot bound
    // `min_dy`, the caller sets it, so this stays with the Manager Safe: no sub-role grants it.
    allowErc20Approve([USDC, USDG], [curveUsdgUsdcPool]),
    allow.mainnet.curve.usdgUsdcPool["exchange(int128,int128,uint256,uint256)"](
      0,
      1
    ),
    allow.mainnet.curve.usdgUsdcPool["exchange(int128,int128,uint256,uint256)"](
      1,
      0
    ),

    // Morpho Vaults - force deallocate (pull liquidity out of the underlying markets before a
    // withdrawal), onBehalf pinned to the avatar
    ...[
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ].map((vault) => ({
      ...allow.mainnet.morpho.vault.forceDeallocate(
        undefined,
        undefined,
        undefined,
        c.avatar
      ),
      targetAddress: vault,
    })),

    // Origin ARM - WETH ARM (MultiAssetARM): buys discounted LSTs and redeems them through the
    // Lido / ether.fi queues. deposit(assets) mints the shares to the caller (the avatar). Redeem
    // goes through the onchain-accounting assistant (delegatecall), which files each request with
    // the adapter this fund's NAV reads; claims pay the avatar only. Not scoped: direct
    // requestRedeem (an unfiled request is missing from NAV) and claimRedeem, the receiver overload
    // of deposit, swaps, operator/owner functions and the base-asset redeem paths (operator-only).
    allowErc20Approve([WETH], [armWeth]),
    allow.mainnet.origin.armWeth["deposit(uint256)"](),
    allow.mainnet.origin.armWethAssistant.requestRedeem(undefined, {
      delegatecall: true,
    }),
    allow.mainnet.origin.armWethAssistant.claimRedeem(undefined, {
      delegatecall: true,
    }),
    // evict also unblocks a claim if an ARM upgrade changes the request layout: the assistant's claim
    // reverts until the entry is evicted.
    ...allowOriginArmWethAssistedBalanceRecoveryMainnet(),

    // Shares contract - redemptions are paid by the shares contract pulling the asset from the
    // avatar (safeTransferFrom(avatar, receiver)), so it needs an allowance on every asset the
    // fund settles in. WETH was approved (max) at deploy; wstETH (added via updateAsset with
    // canRedeem = false) still has 0 and needs this approval before canRedeem is flipped to
    // true. Scoped so either can be set, topped up or reset to 0.
    allowErc20Approve([WETH, wstETH], [parameters.shares]),

    // Sky - LitePSM DAI <-> USDC and UsdsPsmWrapper USDS <-> USDC (tin / tout 0): turn a
    // borrowed DAI or USDS into USDC and back for the repay. sellGem pulls USDC, buyGem pulls
    // DAI / USDS; `usr` (the receiver) pinned to the avatar. The *NoFee variants stay closed.
    allowErc20Approve([DAI, USDC], [contracts.mainnet.spark.litePsmUsdcA]),
    allow.mainnet.spark.litePsmUsdcA.buyGem(c.avatar),
    allow.mainnet.spark.litePsmUsdcA.sellGem(c.avatar),
    allowErc20Approve([USDC, USDS], [contracts.mainnet.spark.UsdsPsmWrapper]),
    allow.mainnet.spark.UsdsPsmWrapper.buyGem(c.avatar),
    allow.mainnet.spark.UsdsPsmWrapper.sellGem(c.avatar),

    // YieldBasis - yb-WETH LT (market 10): deposit WETH and withdraw. Receiver pinned to the
    // avatar. emergency_withdraw is the only exit once the market is killed: it pulls crvUSD
    // from the avatar to repay the LT's debt (or pays surplus crvUSD out), hence the crvUSD
    // approval. Not scoped: the default-receiver overloads and admin functions. Not in defi-kit.
    allowErc20Approve([WETH, crvUSD], [contracts.mainnet.yieldBasis.ybWeth]),
    allow.mainnet.yieldBasis.ybWeth["deposit(uint256,uint256,uint256,address)"](
      undefined,
      undefined,
      undefined,
      c.avatar
    ),
    allow.mainnet.yieldBasis.ybWeth["withdraw(uint256,uint256,address)"](
      undefined,
      undefined,
      c.avatar
    ),
    allow.mainnet.yieldBasis.ybWeth["emergency_withdraw(uint256,address)"](
      undefined,
      c.avatar
    ),
    // yb-WETH gauge (ERC-4626 over yb-WETH, pays YB emissions). Unstaked is the default
    // posture (unstaked shares earn the pool fees); staking swaps those fees for YB. Shares,
    // owner and YB claims pinned to the avatar. claim(reward, user) always pays `user`.
    allowErc20Approve(
      [contracts.mainnet.yieldBasis.ybWeth],
      [contracts.mainnet.yieldBasis.ybWethGauge]
    ),
    allow.mainnet.yieldBasis.ybWethGauge.deposit(undefined, c.avatar),
    allow.mainnet.yieldBasis.ybWethGauge.withdraw(
      undefined,
      c.avatar,
      c.avatar
    ),
    allow.mainnet.yieldBasis.ybWethGauge.redeem(undefined, c.avatar, c.avatar),
    allow.mainnet.yieldBasis.ybWethGauge["claim(address,address)"](
      YB,
      c.avatar
    ),

    // Merkl - Claim incentives accrued by the avatar (Aave v4 borrow rebates, Morpho vault
    // campaigns). Also the parent permission for the HARVESTER sub-role, which runs through
    // this role. `users` is pinned to the avatar Safe so rewards can never be claimed to a
    // third party; `tokens`/`amounts`/`proofs` stay open because the merkle proof binds them.
    // One `c.or` branch per array length (number of reward tokens in a single claim).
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

    // Safe upgrade 1.4.1 -> 1.5.0 of the Portfolio Safe (avatar), through the Roles modifier.
    // Only `migrateWithFallbackHandler()` on Safe's own SafeMigration library, by delegatecall
    // (the library refuses a plain call). It has no arguments: the new singleton and fallback
    // handler are immutables of that deployment, so the role cannot point the Safe anywhere
    // else. Not reachable: migrateSingleton, the L2 variants, any other migration contract.
    {
      targetAddress: safeMigration150,
      selector: "0xed007fc6", // migrateWithFallbackHandler()
      delegatecall: true,
    },
  ] satisfies PermissionList
