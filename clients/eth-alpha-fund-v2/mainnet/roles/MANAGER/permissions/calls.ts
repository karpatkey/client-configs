import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import {
  compoundV3,
  crvUSD,
  eETH,
  morpho,
  USDC,
  USDG,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"
import { contracts } from "@/contracts"
import {
  allowErc20Approve,
  allowEtherfiAssistedBalanceRecoveryMainnet,
} from "@/helpers"
import { PermissionList } from "@/types"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
} from "../../../addresses"
import { Parameters } from "../../../parameters"
import { modifyWstethWeeth, multicallMintWstethWeeth } from "../../../uniswapV4"

const armWeth = contracts.mainnet.origin.armWeth
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke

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
const mainDebt = c.or(main.usdcCore, main.usdgCore)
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

    // ether.fi - stake ETH for eETH / weETH, wrap/unwrap, withdraw through the
    // onchain-accounting assistant (delegatecall) so the Withdraw Request NFT is tracked by
    // the NAV adapter. Same block as eth-alpha-fund.
    allow.mainnet.etherfi.liquidityPool["deposit()"]({ send: true }),
    allowErc20Approve([eETH], [contracts.mainnet.etherfi.liquidityPool]),
    allow.mainnet.etherfi.assistant.requestWithdraw(undefined, {
      delegatecall: true,
    }),
    allow.mainnet.etherfi.assistant.claimWithdraw(undefined, {
      delegatecall: true,
    }),
    allow.mainnet.etherfi.depositAdapter.depositETHForWeETH(undefined, {
      send: true,
    }),
    allowErc20Approve([eETH], [contracts.mainnet.etherfi.weEth]),
    allow.mainnet.etherfi.weEth.wrap(),
    allow.mainnet.etherfi.weEth.unwrap(),
    allow.mainnet.etherfi.kingDistributor.claim(c.avatar),
    ...allowEtherfiAssistedBalanceRecoveryMainnet(),

    // Aave v4 - the Spokes pull the asset on supply (LSTs) and on repay (USDC, USDG)
    allowErc20Approve([wstETH, weETH, USDC, USDG], [mainSpoke]),
    allowErc20Approve([wstETH, USDC, USDG], [bluechipSpoke]),

    // Aave v4 Main Spoke (Core Hub) - wstETH (1) / weETH (2) collateral; USDC (7) / USDG (11)
    // debt. `setUsingAsCollateral` is left open in its bool so the manager can also turn it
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
    // and USDG Core (11) debt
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

    // Compound v3 - USDC Market (cUSDCv3): wstETH / weETH collateral, USDC debt (the
    // no-incentive best venue for strategy 1). supply / withdraw(asset, amount) always act for
    // msg.sender, the avatar: supply LST adds collateral and supply USDC repays; withdraw LST
    // removes collateral and withdraw USDC borrows. No To / From variants, allow / allowBySig,
    // transfers or buyCollateral. The Comet pulls the asset, hence the approval.
    allowErc20Approve([wstETH, weETH, USDC], [compoundV3.cUSDCv3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(c.or(wstETH, weETH, USDC)),
      targetAddress: compoundV3.cUSDCv3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH, USDC)),
      targetAddress: compoundV3.cUSDCv3,
    },

    // Morpho Vault - kpk USDC Yield RWA: second USDC sink for strategy 1 (not in defi-kit)
    allowErc20Approve([USDC], [morpho.kpkUsdcYieldRWA]),
    {
      ...allow.mainnet.morpho.vault.deposit(undefined, c.avatar),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },
    {
      ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },
    {
      ...allow.mainnet.morpho.vault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: morpho.kpkUsdcYieldRWA,
    },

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
    // Lido / ether.fi queues. deposit(assets) mints the shares to the caller (the avatar);
    // requestRedeem burns the caller's shares into a request whose `withdrawer` is the caller,
    // and claimRedeem pays WETH to that withdrawer only. Not scoped: the receiver overload of
    // deposit, swaps, operator/owner functions and the base-asset redeem paths (operator-only).
    allowErc20Approve([WETH], [armWeth]),
    allow.mainnet.origin.armWeth["deposit(uint256)"](),
    allow.mainnet.origin.armWeth.requestRedeem(),
    allow.mainnet.origin.armWeth.claimRedeem(),

    // Shares contract - redemptions are paid by the shares contract pulling the asset from the
    // avatar (safeTransferFrom(avatar, receiver)), so it needs an allowance on every asset the
    // fund settles in. WETH was approved (max) at deploy; wstETH (added via updateAsset with
    // canRedeem = false) still has 0 and needs this approval before canRedeem is flipped to
    // true. Scoped so either can be set, topped up or reset to 0.
    allowErc20Approve([WETH, wstETH], [parameters.shares]),

    // Uniswap v4 - wstETH/weETH 0.01% LP (no hooks). Funds move through Permit2 to the
    // PositionManager. modifyLiquidities is limited to increase, decrease/collect and burn, and
    // multicall to one modifyLiquidities mint; the pool key, currencies and every recipient are
    // pinned (uniswapV4.ts). Not in defi-kit (only Uniswap v3 is).
    allowErc20Approve([wstETH, weETH], [contracts.mainnet.uniswap.permit2]),
    allow.mainnet.uniswap.permit2.approve(
      c.or(wstETH, weETH),
      contracts.mainnet.uniswapV4.positionManager
    ),
    allow.mainnet.uniswapV4.positionManager.multicall(multicallMintWstethWeeth),
    allow.mainnet.uniswapV4.positionManager.modifyLiquidities(
      modifyWstethWeeth(parameters.avatar)
    ),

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
  ] satisfies PermissionList
