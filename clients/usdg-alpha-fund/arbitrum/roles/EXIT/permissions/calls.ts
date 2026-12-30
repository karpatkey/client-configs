import { c } from "zodiac-roles-sdk"
import { allow } from "zodiac-roles-sdk/kit"
import { morpho, syrupUSDG, USDG } from "@/addresses/arb1"
import { contracts } from "@/contracts"
import { allowErc20Approve } from "@/helpers"
import { PermissionList } from "@/types"
import { Parameters } from "../../../parameters"

const morphoBlue = contracts.arbitrumOne.morpho.morphoBlue

// Morpho Blue market of the syrupUSDG loop - id:
// 0xfc2a80cb390c45e7e79ad24792123fbf5a96d4653db44e29646fa7af159dda7c
const syrupUsdgMarket = {
  loanToken: USDG,
  collateralToken: syrupUSDG,
  oracle: morpho.oracleSyrupUsdgUsdg,
  irm: morpho.adaptativeCurveIrm,
  lltv: "915000000000000000",
}

const vaults = [morpho.gauntletUsdgPremium, morpho.steakhouseUsdgPro]

// EXIT (position exit agents, on the Sub Roles Modifier): unwind only, into the avatar Safe.
// No deposit, supply or borrow, nothing that can put funds into a venue.
export default (parameters: Parameters) =>
  [
    // Morpho Blue - repay the avatar's USDG debt (the approval is for the repay) and withdraw its
    // syrupUSDG collateral to the avatar, on this market only
    allowErc20Approve([USDG], [morphoBlue]),
    allow.arbitrumOne.morpho.morphoBlue.repay(
      syrupUsdgMarket,
      undefined,
      undefined,
      c.avatar,
      "0x"
    ),
    allow.arbitrumOne.morpho.morphoBlue.withdrawCollateral(
      syrupUsdgMarket,
      undefined,
      c.avatar,
      c.avatar
    ),

    // Morpho Vaults - withdraw / redeem to the avatar
    ...vaults.flatMap((vault) => [
      {
        ...allow.arbitrumOne.morpho.vault.withdraw(
          undefined,
          c.avatar,
          c.avatar
        ),
        targetAddress: vault,
      },
      {
        ...allow.arbitrumOne.morpho.vault.redeem(undefined, c.avatar, c.avatar),
        targetAddress: vault,
      },
    ]),
  ] satisfies PermissionList
