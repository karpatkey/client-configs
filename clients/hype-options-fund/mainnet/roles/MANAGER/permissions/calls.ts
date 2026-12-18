import { c } from "zodiac-roles-sdk"
import { PermissionList } from "@/types"
import { derive, layerZero, allowanceKey } from "../../../addresses"
import { Parameters } from "../../../parameters"
import { sessionKeyCondition } from "../../../sessionKeys"

const subaccounts = (parameters: Parameters) =>
  parameters.deriveSubaccountIds.length === 1
    ? parameters.deriveSubaccountIds[0]
    : c.or(...(parameters.deriveSubaccountIds as [number, number, ...number[]]))

export default (parameters: Parameters) =>
  [
    // HYPE OFT - approve, spender pinned to the Derive OnchainActionManager. Used before every
    // deposit; the amount is free but only Derive can pull it.
    {
      targetAddress: derive.hypeOft,
      signature: "approve(address,uint256)",
      condition: c.calldataMatches(
        [derive.actionManager],
        ["address", "uint256"]
      ),
    },
    // Derive ActionManager.depositToNewSubaccount(asset, amount, managerId, fallbackRecipient) -
    // open a new portfolio-margin subaccount with HYPE; metered by the same allowance; manager
    // id pinned to portfolio margin; refunds to the avatar only. Manager Safe only (the
    // keeper has no such entry).
    {
      targetAddress: derive.actionManager,
      signature: "depositToNewSubaccount(address,uint256,uint32,address)",
      condition: c.calldataMatches(
        [
          derive.hypeLabel,
          c.withinAllowance(allowanceKey.hypeDeriveDeposit),
          derive.portfolioManagerId,
          c.avatar,
        ],
        ["address", "uint256", "uint32", "address"]
      ),
    },

    // Derive ActionManager.deposit(asset, amount, subaccountId, fallbackRecipient) - deposit HYPE
    // into one of the fund's own subaccounts; metered by the HYPE_DERIVE_DEPOSIT allowance;
    // a refund can only go to the avatar.
    {
      targetAddress: derive.actionManager,
      signature: "deposit(address,uint256,uint64,address)",
      condition: c.calldataMatches(
        [
          derive.hypeLabel,
          c.withinAllowance(allowanceKey.hypeDeriveDeposit),
          subaccounts(parameters),
          c.avatar,
        ],
        ["address", "uint256", "uint64", "address"]
      ),
    },

    // Derive ActionManager.withdraw(params) - withdraw HYPE or USDC from a fund subaccount to the avatar. Struct (subaccountId, protocolAsset,
    // maxFeeUsdE18, recipient, amountInUnderlying, forceBatch): subaccount = one of the fund's,
    // asset = HYPE or USDC, fee ceiling from parameters, recipient = avatar, amount free,
    // forceBatch false. Payable: the ActionManager takes exactly its withdrawal fee in ETH
    // from the avatar.
    {
      targetAddress: derive.actionManager,
      signature: "withdraw((uint64,address,uint128,address,uint128,bool))",
      condition: c.calldataMatches(
        [
          c.matches([
            subaccounts(parameters),
            c.or(derive.hypeLabel, derive.usdcLabel),
            c.lte(parameters.maxWithdrawFeeUsdE18),
            c.avatar,
            undefined,
            false,
          ]),
        ],
        ["(uint64,address,uint128,address,uint128,bool)"]
      ),
      send: true,
    },
    // Derive ActionManager.submit(actionType, data) with actionType 51 (SetSessionKey): register
    // or revoke exactly the pinned keys, each by the whole payload (key, expiry, scopes and
    // subaccounts all pinned), so no other key and no extra scope can be registered. The key then
    // signs trades off-chain, where no Roles mod can bound it.
    {
      targetAddress: derive.actionManager,
      signature: "submit(uint64,bytes)",
      condition: c.calldataMatches(
        [
          derive.actionTypeSetSessionKey,
          sessionKeyCondition(parameters.sessionKeys),
        ],
        ["uint64", "bytes"]
      ),
    },

    // HYPE OFT - send HYPE back to HyperEVM (the Manager Safe's exit path). LayerZero SendParam pinned: destination
    // HyperEVM, receiver = the avatar on HyperEVM (same address), no composed message, no
    // extra options (they can carry a native drop to an arbitrary receiver), no OFT command;
    // refund address = avatar, no LZ-token fee. Amount is free. Payable: the OFT takes the
    // LayerZero fee from the avatar.
    {
      targetAddress: derive.hypeOft,
      signature:
        "send((uint32,bytes32,uint256,uint256,bytes,bytes,bytes),(uint256,uint256),address)",
      condition: c.calldataMatches(
        [
          c.matches([
            layerZero.hyperEvmEid,
            ("0x" +
              parameters.avatar
                .slice(2)
                .padStart(64, "0")
                .toLowerCase()) as `0x${string}`,
            undefined,
            undefined,
            "0x",
            "0x",
            "0x",
          ]),
          c.matches([undefined, 0]),
          c.avatar,
        ],
        [
          "(uint32,bytes32,uint256,uint256,bytes,bytes,bytes)",
          "(uint256,uint256)",
          "address",
        ]
      ),
      send: true,
    },
  ] satisfies PermissionList
