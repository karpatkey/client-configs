import { c } from "zodiac-roles-sdk"
import { PermissionList } from "@/types"
import { hyperEvm, layerZero } from "../../../addresses"
import { Parameters } from "../../../parameters"

// Role on the sub Roles mod; every call is re-checked by role MANAGER on the exec mod.
export default (parameters: Parameters) =>
  [
    // WHYPE - wrap native HYPE: deposit(), payable, takes the avatar's native HYPE.
    { targetAddress: hyperEvm.whype, signature: "deposit()", send: true },
    // WHYPE - unwrap: withdraw(uint256) pays the avatar itself (msg.sender).
    { targetAddress: hyperEvm.whype, signature: "withdraw(uint256)" },

    // Derive HYPE adapter - send native HYPE to Ethereum (the keeper sends HYPE to Derive's side). LayerZero SendParam
    // pinned: destination Ethereum, receiver = the avatar on Ethereum (same address), no
    // composed message, no extra options, no OFT command; refund = avatar, no LZ-token fee.
    // Amount is free. Payable: the adapter takes amount + LayerZero fee from the avatar.
    {
      targetAddress: hyperEvm.hypeAdapter,
      signature:
        "send((uint32,bytes32,uint256,uint256,bytes,bytes,bytes),(uint256,uint256),address)",
      condition: c.calldataMatches(
        [
          c.matches([
            layerZero.ethereumEid,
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
