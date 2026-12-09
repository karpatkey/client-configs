import { AbiCoder } from "ethers"
import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { uniswapV4WstethWeethPoolKey as key } from "./addresses"

// Uniswap v4 PositionManager.modifyLiquidities(unlockData, deadline) takes
// unlockData = abi.encode(bytes actions, bytes[] params): one action byte per params entry. The
// action string is pinned exactly, so no other action (SWEEP, TAKE, CLEAR_OR_TAKE, WRAP, ...) can
// be added. Action ids (v4-periphery Actions.sol): INCREASE 0x00, DECREASE 0x01, MINT 0x02,
// BURN 0x03, SETTLE_PAIR 0x0d, TAKE_PAIR 0x11. tokenId stays open: increase, decrease and burn
// revert unless the avatar owns or is approved for the position (onlyIfApproved).
//
// The Roles integrity check needs Or siblings with one type tree, and array entries after the
// first to be plain bytes. So the SETTLE_PAIR / TAKE_PAIR entries are pinned as exact bytes, and
// mint (whose first entry is decoded to pin the pool key and owner) goes through multicall
// with a single modifyLiquidities call inside.

const abi = AbiCoder.defaultAbiCoder()

// SETTLE_PAIR(wstETH, weETH): the avatar pays both currencies through Permit2
const settlePair = abi.encode(
  ["address", "address"],
  [key.currency0, key.currency1]
)

// TAKE_PAIR(wstETH, weETH, avatar): both currencies out to the avatar only
const takePairTo = (avatar: `0x${string}`) =>
  abi.encode(
    ["address", "address", "address"],
    [key.currency0, key.currency1, avatar]
  )

// INCREASE + SETTLE_PAIR, DECREASE + TAKE_PAIR (liquidity 0 collects fees), BURN + TAKE_PAIR.
// A mismatched pair (e.g. increase with TAKE_PAIR) reverts in the PositionManager.
export const modifyWstethWeeth = (avatar: `0x${string}`) =>
  c.abiEncodedMatches(
    [
      c.or("0x000d", "0x0111", "0x0311"),
      c.matches([undefined, c.or(settlePair, takePairTo(avatar))] as any),
    ],
    ["bytes", "bytes[]"]
  )

// DECREASE + TAKE_PAIR and BURN + TAKE_PAIR only (EXIT)
export const decreaseWstethWeeth = (avatar: `0x${string}`) =>
  c.abiEncodedMatches(
    [
      c.or("0x0111", "0x0311"),
      c.matches([undefined, takePairTo(avatar)] as any),
    ],
    ["bytes", "bytes[]"]
  )

// MINT_POSITION + SETTLE_PAIR: a new position in the wstETH/weETH 0.01% pool (no hooks), NFT
// to the avatar. Ticks, liquidity, max amounts and hookData stay open.
const mintWstethWeeth = c.abiEncodedMatches(
  [
    "0x020d",
    c.matches([
      c.abiEncodedMatches(
        [
          [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
          undefined, // tickLower
          undefined, // tickUpper
          undefined, // liquidity
          undefined, // amount0Max
          undefined, // amount1Max
          c.avatar, // owner
        ],
        [
          "(address,address,uint24,int24,address)",
          "int24",
          "int24",
          "uint256",
          "uint128",
          "uint128",
          "address",
          "bytes",
        ]
      ),
      settlePair,
    ] as any),
  ],
  ["bytes", "bytes[]"]
)

// multicall([modifyLiquidities(mint)]): exactly one inner call, selector pinned
export const multicallMintWstethWeeth = c.matches([
  c.calldataMatches(
    allow.mainnet.uniswapV4.positionManager.modifyLiquidities(mintWstethWeeth)
  ),
] as any)
