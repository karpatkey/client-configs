import { c } from "zodiac-roles-sdk"
import { zeroAddress } from "@/addresses"
import { allow } from "zodiac-roles-sdk/kit"
import {
  COMP,
  EUL,
  FLUID,
  sUSDC,
  sUSDS,
  syrupUSDC,
  USDC,
  USDCe,
  USDS,
  USDT,
  compoundV3,
  euler,
  fluid,
} from "@/addresses/arb1"
import { COMP as COMP_eth } from "@/addresses/eth"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../../arbitrum/parameters"

export default (parameters: Parameters) =>
  [
    // Compound v3 - USDC
    allowErc20Approve([USDC], [compoundV3.cUsdcV3]),
    {
      ...allow.arbitrumOne.compoundV3.comet.supply(USDC),
      targetAddress: compoundV3.cUsdcV3,
    },
    {
      ...allow.arbitrumOne.compoundV3.comet.withdraw(USDC),
      targetAddress: compoundV3.cUsdcV3,
    },

    // Compound v3 - USDC.e
    allowErc20Approve([USDCe], [compoundV3.cUsdceV3]),
    {
      ...allow.arbitrumOne.compoundV3.comet.supply(USDCe),
      targetAddress: compoundV3.cUsdceV3,
    },
    {
      ...allow.arbitrumOne.compoundV3.comet.withdraw(USDCe),
      targetAddress: compoundV3.cUsdceV3,
    },

    // Compound v3 - USDT
    allowErc20Approve([USDT], [compoundV3.cUsdtV3]),
    {
      ...allow.arbitrumOne.compoundV3.comet.supply(USDT),
      targetAddress: compoundV3.cUsdtV3,
    },
    {
      ...allow.arbitrumOne.compoundV3.comet.withdraw(USDT),
      targetAddress: compoundV3.cUsdtV3,
    },

    // Compound v3 - Claim COMP rewards
    allow.arbitrumOne.compoundV3.cometRewards.claim(undefined, c.avatar),

    // Euler - sUSDC
    allowErc20Approve([sUSDC], [euler.esUsdc]),
    {
      ...allow.arbitrumOne.euler.eVault.deposit(undefined, c.avatar),
      targetAddress: euler.esUsdc,
    },
    {
      ...allow.arbitrumOne.euler.eVault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: euler.esUsdc,
    },
    {
      ...allow.arbitrumOne.euler.eVault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: euler.esUsdc,
    },

    // Euler - sUSDS
    allowErc20Approve([sUSDS], [euler.esUsds]),
    {
      ...allow.arbitrumOne.euler.eVault.deposit(undefined, c.avatar),
      targetAddress: euler.esUsds,
    },
    {
      ...allow.arbitrumOne.euler.eVault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: euler.esUsds,
    },
    {
      ...allow.arbitrumOne.euler.eVault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: euler.esUsds,
    },

    // Euler - USDC
    allowErc20Approve([USDC], [euler.eUsdc]),
    {
      ...allow.arbitrumOne.euler.eVault.deposit(undefined, c.avatar),
      targetAddress: euler.eUsdc,
    },
    {
      ...allow.arbitrumOne.euler.eVault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: euler.eUsdc,
    },
    {
      ...allow.arbitrumOne.euler.eVault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: euler.eUsdc,
    },

    // Euler - USDT
    allowErc20Approve([USDT], [euler.eUsdt]),
    {
      ...allow.arbitrumOne.euler.eVault.deposit(undefined, c.avatar),
      targetAddress: euler.eUsdt,
    },
    {
      ...allow.arbitrumOne.euler.eVault.withdraw(undefined, c.avatar, c.avatar),
      targetAddress: euler.eUsdt,
    },
    {
      ...allow.arbitrumOne.euler.eVault.redeem(undefined, c.avatar, c.avatar),
      targetAddress: euler.eUsdt,
    },

    // Euler - Claim rEUL
    // claimAll (0x24a76995) - This is the function used by the UI
    allow.arbitrumOne.euler.claimAll[
      "claimAll(address,address[],(address,uint256[],uint64,bytes32[])[])"
    ](c.avatar),
    // claimAll (0x13e7e058) - Included for completeness; not used by the UI
    allow.arbitrumOne.euler.claimAll["claimAll(address,address[])"](c.avatar),
    // claimAll (0xcb417671) - Included for completeness; not used by the UI
    allow.arbitrumOne.euler.claimAll[
      "claimAll(address,(address,uint256[],uint64,bytes32[])[])"
    ](c.avatar),

    // Euler - Unlock rEUL to EUL
    // This is the function used by the UI
    allow.arbitrumOne.euler.vaultConnector.batch(
      c.matches([
        {
          targetContract: contracts.arbitrumOne.euler.rEul,
          onBehalfOfAccount: c.avatar,
          data: c.calldataMatches(
            allow.arbitrumOne.euler.rEul.withdrawToByLockTimestamp(c.avatar)
          ),
        },
      ])
    ),
    // Included for completeness
    allow.arbitrumOne.euler.rEul.withdrawToByLockTimestamp(c.avatar),
    // Included for completeness; not used by the UI
    allow.arbitrumOne.euler.rEul.withdrawToByLockTimestamps(c.avatar),
    // Included for completeness; not used by the UI
    allow.arbitrumOne.euler.rEul.withdrawTo(c.avatar),

    // Fluid - FLUID Rewards
    {
      ...allow.arbitrumOne.fluid.merkleDistributor.claim(c.avatar),
      targetAddress: fluid.fluidRewardsJul2025,
    },
    // Fluid - fGHO Rewards
    {
      ...allow.arbitrumOne.fluid.merkleDistributor.claim(c.avatar),
      targetAddress: fluid.fGhoRewardsJul2025,
    },

    // Merkl - Rewards
    allow.arbitrumOne.merkl.angleDistributor.claim(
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

    // Spark - sUSDC
    allowErc20Approve([USDC], [sUSDC]),
    allow.arbitrumOne.spark.sUSDC["deposit(uint256,address,uint256,uint16)"](
      undefined,
      c.avatar
    ),
    allow.arbitrumOne.spark.sUSDC["withdraw(uint256,address,address,uint256)"](
      undefined,
      c.avatar
    ),
    allow.arbitrumOne.spark.sUSDC["redeem(uint256,address,address,uint256)"](
      undefined,
      c.avatar,
      c.avatar
    ),

    // Spark - sUSDS
    allowErc20Approve([USDC, USDS, sUSDS], [contracts.arbitrumOne.spark.psm3]),
    // Deposit USDC or USDS / Withdraw all USDC or USDS
    allow.arbitrumOne.spark.psm3.swapExactIn(
      c.or(sUSDS, USDC, USDS),
      c.or(sUSDS, USDC, USDS),
      undefined,
      undefined,
      c.avatar
    ),
    // Withdraw a specific amount of USDC or USDS
    allow.arbitrumOne.spark.psm3.swapExactOut(
      sUSDS,
      c.or(USDC, USDS),
      undefined,
      undefined,
      c.avatar
    ),

    /*********************************************
     * Swaps
     *********************************************/
    // FluidDexT1 - FLUID -> ETH
    allowErc20Approve([FLUID], [contracts.arbitrumOne.fluid.fluidDexT1]),
    allow.arbitrumOne.fluid.fluidDexT1.swapIn(
      true,
      undefined,
      undefined,
      c.avatar
    ),

    /*********************************************
     * Bridge
     *********************************************/
    // Arbitrum -> Mainnet
    // EUL - Stargate
    // https://docs.layerzero.network/v2/developers/evm/oft/oft-patterns-extensions#sending-token
    // https://docs.stargate.finance/developers/protocol-docs/transfer
    allowErc20Approve([EUL], [contracts.arbitrumOne.euler.oftAdapter]),
    allow.arbitrumOne.euler.oftAdapter.send(
      {
        dstEid: "30101", // Ethereum
        to: "0x" + parameters.avatar.slice(2).padStart(64, "0"),
        // 0x = default / no LayerZero options
        // 0x0003 = empty LayerZero TYPE_3 options container (OptionsBuilder.newOptions())
        // https://github.com/LayerZero-Labs/LayerZero-v2/blob/9c741e7f9790639537b1710a203bcdfd73b0b9ac/packages/layerzero-v2/evm/oapp/contracts/oapp/libs/OptionsBuilder.sol#L22
        // https://arbiscan.io/address/0x174834a9DE4C2f0c13c7353e62C229E8D607c808#code#F9#L91
        extraOptions: c.or("0x", "0x0003"),
        composeMsg: "0x",
        oftCmd: c.or("0x", "0x01"), // https://docs.stargate.finance/developers/protocol-docs/transfer#sendparamoftcmd
      },
      undefined,
      c.avatar,
      {
        send: true,
      }
    ),

    // COMP - Arbitrum Bridge
    allowErc20Approve(
      [COMP],
      [contracts.arbitrumOne.arbitrumBridge.gatewayRouter]
    ),
    allow.arbitrumOne.arbitrumBridge.gatewayRouter[
      "outboundTransfer(address,address,uint256,bytes)"
    ](COMP_eth, c.avatar, undefined, "0x"),

    // syrupUSDC - Chainlink - transporter.io
    allowErc20Approve([syrupUSDC], [contracts.arbitrumOne.chainlink.router]),
    allow.arbitrumOne.chainlink.router.ccipSend(
      "5009297550715157269", // https://docs.chain.link/ccip/directory/mainnet/chain/mainnet
      {
        receiver: "0x" + parameters.avatar.slice(2).padStart(64, "0"),
        data: "0x",
        // https://docs.chain.link/ccip/api-reference/evm/v1.6.1/client#evmtokenamount
        tokenAmounts: c.matches([
          {
            token: syrupUSDC,
            amount: undefined,
          },
        ]),
        feeToken: zeroAddress,
        // https://docs.chain.link/ccip/api-reference/evm/v1.6.1/client#generic_extra_args_v2_tag
        // https://docs.chain.link/ccip/api-reference/evm/v1.6.1/client#genericextraargsv2
        extraArgs: c.or(
          "0x",
          "0x181dcf1000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001"
        ),
      },
      {
        send: true,
      }
    ),

    // USDC - Stargate
    allowErc20Approve([USDC], [contracts.arbitrumOne.stargate.poolUsdc]),
    allow.arbitrumOne.stargate.poolUsdc.send(
      {
        dstEid: "30101", // Mainnet ID
        to: "0x" + parameters.avatar.slice(2).padStart(64, "0"),
        // 0x = default / no LayerZero options
        // 0x0003 = empty LayerZero TYPE_3 options container (OptionsBuilder.newOptions())
        // https://github.com/LayerZero-Labs/LayerZero-v2/blob/9c741e7f9790639537b1710a203bcdfd73b0b9ac/packages/layerzero-v2/evm/oapp/contracts/oapp/libs/OptionsBuilder.sol#L22
        extraOptions: c.or("0x", "0x0003"),
        composeMsg: "0x",
        oftCmd: c.or("0x", "0x01"), // https://docs.stargate.finance/developers/protocol-docs/transfer#sendparamoftcmd
      },
      undefined,
      c.avatar,
      {
        send: true,
      }
    ),

    // USDC - Chainlink - transporter.io
    allowErc20Approve([USDC], [contracts.arbitrumOne.chainlink.router]),
    allow.arbitrumOne.chainlink.router.ccipSend(
      "5009297550715157269", // https://docs.chain.link/ccip/directory/mainnet/chain/mainnet
      {
        receiver: "0x" + parameters.avatar.slice(2).padStart(64, "0"),
        data: "0x",
        // https://docs.chain.link/ccip/api-reference/evm/v1.6.1/client#evmtokenamount
        tokenAmounts: c.matches([
          {
            token: USDC,
            amount: undefined,
          },
        ]),
        feeToken: zeroAddress,
        // https://docs.chain.link/ccip/api-reference/evm/v1.6.1/client#generic_extra_args_v2_tag
        // https://docs.chain.link/ccip/api-reference/evm/v1.6.1/client#genericextraargsv2
        extraArgs: c.or(
          "0x",
          "0x181dcf1000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001"
        ),
      },
      {
        send: true,
      }
    ),
  ] satisfies PermissionList
