import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import {
  compoundV3,
  crvUSD,
  DAI,
  morpho,
  USDC,
  USDG,
  USDS,
  weETH,
  WETH,
  wstETH,
} from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
  etherfiWithdrawalAssistant,
} from "../../../addresses"
import { Parameters } from "../../../parameters"

const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const litePsmUsdc = contracts.mainnet.spark.litePsmUsdcA
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const morphoBlue = contracts.mainnet.morpho.morphoBlue
const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const poolPrimeV3 = contracts.mainnet.aaveV3.poolPrimeV3
const sparkPool = contracts.mainnet.spark.poolV3
const usdsPsmWrapper = contracts.mainnet.spark.UsdsPsmWrapper

// Morpho Blue markets MANAGER borrows on (USDC loan, 86% LLTV, AdaptiveCurve IRM):
// 0xb323495f... wstETH, 0x7e585a93... wstETH, 0x85252bb8... weETH
const wstethUsdcMarket = {
  loanToken: USDC,
  collateralToken: wstETH,
  oracle: morpho.oracleWstEthUsdc,
  irm: morpho.adaptativeCurveIrm,
  lltv: 860000000000000000n,
}
const morphoMarkets = [
  wstethUsdcMarket,
  { ...wstethUsdcMarket, oracle: morpho.oracleWstEthUsdcV2 },
  {
    ...wstethUsdcMarket,
    collateralToken: weETH,
    oracle: morpho.oracleWeEthUsdc,
  },
]

// Position exit: repay debt, withdraw collateral and vault shares, all to the avatar. No
// borrow, no supply of collateral, no deposit into a position (wrapping ETH to WETH aside).
// Every call passes through Exec Roles MANAGER, which must allow it too.
export default (parameters: Parameters) =>
  [
    // WETH - wrap ETH that comes back from an unwind (redemptions settle in WETH)
    allow.mainnet.weth.deposit({ send: true }),

    // Aave v3 Core - repay the avatar's USDC debt (the Pool pulls USDC). No borrow.
    allowErc20Approve([USDC], [poolCoreV3]),
    allow.mainnet.aaveV3.poolCoreV3.repay(USDC, undefined, undefined, c.avatar),

    // Aave v3 Prime - repay the avatar's USDC debt, withdraw wstETH collateral to the avatar
    allowErc20Approve([USDC], [poolPrimeV3]),
    allow.mainnet.aaveV3.poolPrimeV3.repay(
      USDC,
      undefined,
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV3.poolPrimeV3.withdraw(wstETH, undefined, c.avatar),

    // Spark - repay the avatar's DAI / USDC / USDS debt. No borrow.
    allowErc20Approve([DAI, USDC, USDS], [sparkPool]),
    allow.mainnet.spark.poolV3.repay(
      c.or(DAI, USDC, USDS),
      undefined,
      undefined,
      c.avatar
    ),

    // Aave v3 Core and Spark - withdraw supplied WETH / wstETH / weETH to the avatar
    allow.mainnet.aaveV3.poolCoreV3.withdraw(
      c.or(WETH, wstETH, weETH),
      undefined,
      c.avatar
    ),
    allow.mainnet.spark.poolV3.withdraw(
      c.or(WETH, wstETH, weETH),
      undefined,
      c.avatar
    ),

    // Aave v4 - repay USDC / USDG on both Spokes, then withdraw the LST collateral
    allowErc20Approve([USDC, USDG], [mainSpoke]),
    allowErc20Approve([USDC, USDG], [bluechipSpoke]),
    allow.mainnet.aaveV4.mainSpoke.repay(
      c.or(main.usdcCore, main.usdgCore),
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.mainSpoke.withdraw(
      c.or(main.wstethCore, main.weethCore),
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.repay(
      c.or(bluechip.usdcPrime, bluechip.usdcCore, bluechip.usdgCore),
      undefined,
      c.avatar
    ),
    allow.mainnet.aaveV4.bluechipSpoke.withdraw(
      bluechip.wstethPrime,
      undefined,
      c.avatar
    ),

    // Compound v3 - ciUSDCv3: repay (supply USDC) and withdraw the wstETH collateral. withdraw
    // is not scoped for USDC, so EXIT cannot borrow.
    allowErc20Approve([USDC], [compoundV3.ciUSDCv3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(USDC),
      targetAddress: compoundV3.ciUSDCv3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(wstETH),
      targetAddress: compoundV3.ciUSDCv3,
    },

    // Compound v3 - cUSDCv3: repay (supply USDC) and withdraw the LST collateral. withdraw is
    // not scoped for USDC, so EXIT cannot borrow.
    allowErc20Approve([USDC], [contracts.mainnet.compoundV3.cUsdcV3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(USDC),
      targetAddress: contracts.mainnet.compoundV3.cUsdcV3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH)),
      targetAddress: contracts.mainnet.compoundV3.cUsdcV3,
    },

    // ether.fi - unwrap weETH to eETH, then request the withdrawal and claim the ETH through
    // the v2 onchain-accounting assistant (delegatecall, as on MANAGER), which files each
    // request with the NAV adapter. It requests with recipient = address(this), the avatar, and
    // claims only NFTs the avatar owns. No direct LiquidityPool / NFT calls, no staking, no wrap:
    // EXIT cannot mint eETH / weETH.
    allow.mainnet.etherfi.weEth.unwrap(),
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

    // Morpho Blue - repay the avatar's USDC debt and withdraw its collateral to the avatar on
    // the three markets above. No borrow, no supplyCollateral, no other market.
    allowErc20Approve([USDC], [morphoBlue]),
    ...morphoMarkets.flatMap((market) => [
      allow.mainnet.morpho.morphoBlue.repay(
        market,
        undefined,
        undefined,
        c.avatar,
        "0x"
      ),
      allow.mainnet.morpho.morphoBlue.withdrawCollateral(
        market,
        undefined,
        c.avatar,
        c.avatar
      ),
    ]),

    // Morpho Vaults - withdraw / redeem to the avatar
    ...[
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcPrimeV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ].flatMap((vault) => [
      {
        ...allow.mainnet.morpho.vault.withdraw(undefined, c.avatar, c.avatar),
        targetAddress: vault,
      },
      {
        ...allow.mainnet.morpho.vault.redeem(undefined, c.avatar, c.avatar),
        targetAddress: vault,
      },
    ]),

    // Morpho Vaults - forceDeallocate on behalf of the avatar, for position_exit's manual Morpho
    // V2 exit; the bot skips the call when the penalty is above its configured ceiling.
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

    // Origin ARM - WETH ARM: request a redeem of the avatar's shares and claim the WETH (paid
    // to the request's withdrawer, the avatar). No deposit. Same NAV filing rule as MANAGER.
    allow.mainnet.origin.armWeth.requestRedeem(),
    allow.mainnet.origin.armWeth.claimRedeem(),

    // Sky - LitePSM / UsdsPsmWrapper: sellGem turns USDC into DAI / USDS for a Spark repay;
    // `usr` (the receiver) pinned to the avatar. No buyGem, no *NoFee variants.
    allowErc20Approve([USDC], [litePsmUsdc]),
    allow.mainnet.spark.litePsmUsdcA.sellGem(c.avatar),
    allowErc20Approve([USDC], [usdsPsmWrapper]),
    allow.mainnet.spark.UsdsPsmWrapper.sellGem(c.avatar),

    // YieldBasis - yb-WETH LT: emergency_withdraw only (proportional, no swap; pulls or pays
    // crvUSD). `withdraw` stays with MANAGER: its `min_assets` is set by the caller. No deposit.
    allowErc20Approve([crvUSD], [contracts.mainnet.yieldBasis.ybWeth]),
    allow.mainnet.yieldBasis.ybWeth["emergency_withdraw(uint256,address)"](
      undefined,
      c.avatar
    ),
    // yb-WETH gauge: unstake to the avatar only, no stake.
    allow.mainnet.yieldBasis.ybWethGauge.withdraw(
      undefined,
      c.avatar,
      c.avatar
    ),
    allow.mainnet.yieldBasis.ybWethGauge.redeem(undefined, c.avatar, c.avatar),
  ] satisfies PermissionList
