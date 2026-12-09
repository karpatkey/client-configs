import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import {
  compoundV3,
  crvUSD,
  morpho,
  USDC,
  USDG,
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

const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke

// Position exit: repay debt, withdraw collateral and vault shares, all to the avatar. No
// borrow, no supply of collateral, no deposit into a position (wrapping ETH to WETH aside).
export default (parameters: Parameters) =>
  [
    // WETH - wrap ETH that comes back from an unwind (redemptions settle in WETH)
    allow.mainnet.weth.deposit({ send: true }),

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

    // Compound v3 - cUSDCv3: repay (supply USDC) and withdraw the LST collateral. withdraw is
    // not scoped for USDC, so EXIT cannot borrow.
    allowErc20Approve([USDC], [compoundV3.cUSDCv3]),
    {
      ...allow.mainnet.compoundV3.comet.supply(USDC),
      targetAddress: compoundV3.cUSDCv3,
    },
    {
      ...allow.mainnet.compoundV3.comet.withdraw(c.or(wstETH, weETH)),
      targetAddress: compoundV3.cUSDCv3,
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

    // Morpho Vaults - withdraw / redeem / force deallocate to the avatar
    ...[
      morpho.kpkEthYieldV2,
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
      {
        ...allow.mainnet.morpho.vault.forceDeallocate(
          undefined,
          undefined,
          undefined,
          c.avatar
        ),
        targetAddress: vault,
      },
    ]),

    // Origin ARM - WETH ARM: request a redeem of the avatar's shares and claim the WETH (paid
    // to the request's withdrawer, the avatar). No deposit.
    allow.mainnet.origin.armWeth.requestRedeem(),
    allow.mainnet.origin.armWeth.claimRedeem(),

    // YieldBasis - yb-WETH LT: withdraw to the avatar, and emergency_withdraw (the exit once the
    // market is killed; pulls or pays crvUSD). No deposit, no gauge staking.
    allowErc20Approve([crvUSD], [contracts.mainnet.yieldBasis.ybWeth]),
    allow.mainnet.yieldBasis.ybWeth["withdraw(uint256,uint256,address)"](
      undefined,
      undefined,
      c.avatar
    ),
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
