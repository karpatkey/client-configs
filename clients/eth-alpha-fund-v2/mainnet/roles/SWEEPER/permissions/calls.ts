import { ZeroAddress } from "ethers"
import { allow } from "zodiac-roles-sdk/kit"
import { stETH, wstETH } from "@/addresses/eth"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

// The kpk-agents sweeper for this fund, on its own signer: idle WETH in the Portfolio Safe is
// turned into wstETH (CowSwap when wstETH trades below the Lido rate, else minted at Lido) and
// part of it goes into kpk ETH Yield v2 (_actions.ts). Only the calls the sweeper signs: nothing
// sells wstETH, no other token, venue or receiver.
// Every call passes through Exec Roles MANAGER, which must allow it too.

export default (_parameters: Parameters) =>
  [
    // Lido - stake ETH for stETH (payable, sends ETH). Referral pinned to the zero address.
    allow.mainnet.lido.stEth.submit(ZeroAddress, { send: true }),

    // Lido - wrap the stETH into wstETH; wstETH pulls the stETH, hence the approval. No unwrap,
    // no withdrawal queue.
    allowErc20Approve([stETH], [wstETH]),
    allow.mainnet.lido.wstEth.wrap(),

    // WETH - unwrap to ETH for the Lido mint. No wrap: the sweeper never turns ETH into WETH.
    allow.mainnet.weth.withdraw(),
  ] satisfies PermissionList
