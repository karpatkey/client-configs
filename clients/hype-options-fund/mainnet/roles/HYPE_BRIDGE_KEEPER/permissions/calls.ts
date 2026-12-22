import { c } from "zodiac-roles-sdk"
import { PermissionList } from "@/types"
import { derive, layerZero, allowanceKey } from "../../../addresses"
import { Parameters } from "../../../parameters"

const subaccounts = (parameters: Parameters) =>
  parameters.deriveSubaccountIds.length === 1
    ? parameters.deriveSubaccountIds[0]
    : c.or(...(parameters.deriveSubaccountIds as [number, number, ...number[]]))

// Role on the sub Roles mod; every call is re-checked by role MANAGER on the exec mod. A strict
// subset of MANAGER: no depositToNewSubaccount, no session keys, USDC cannot be withdrawn.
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

    // Derive ActionManager.withdraw(params) - the keeper withdraws HYPE from a fund subaccount to the avatar. Struct (subaccountId, protocolAsset,
    // maxFeeUsdE18, recipient, amountInUnderlying, forceBatch): subaccount = one of the fund's,
    // asset = HYPE, fee ceiling from parameters, recipient = avatar, amount free,
    // forceBatch false. Payable: the ActionManager takes exactly its withdrawal fee in ETH
    // from the avatar.
    {
      targetAddress: derive.actionManager,
      signature: "withdraw((uint64,address,uint128,address,uint128,bool))",
      condition: c.calldataMatches(
        [
          c.matches([
            subaccounts(parameters),
            derive.hypeLabel,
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

    // HYPE OFT - send HYPE back to HyperEVM (the keeper moves HYPE from Derive to HyperEVM). LayerZero SendParam pinned: destination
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
