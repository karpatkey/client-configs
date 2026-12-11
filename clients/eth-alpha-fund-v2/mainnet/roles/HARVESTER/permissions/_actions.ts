import { allow as allowAction } from "defi-kit/eth"
import { WETH, YB } from "@/addresses/eth"

export default [
  // CowSwap - sell the YB claimed from the yb-WETH gauge for WETH, one way. defi-kit adds the
  // YB approval to the vault relayer and pins the receiver to the avatar.
  allowAction.cowswap.swap({ sell: [YB], buy: [WETH] }),
]
