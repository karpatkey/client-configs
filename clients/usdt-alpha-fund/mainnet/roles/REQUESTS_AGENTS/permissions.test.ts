import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import { USDC, USDT, morpho } from "@/addresses/eth"
import { aaveV4BluechipReserve, aaveV4MainReserve } from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Ethereum fork (FORK_RPC).

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const poolCoreV3 = contracts.mainnet.aaveV3.poolCoreV3
const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const bluechipSpoke = contracts.mainnet.aaveV4.bluechipSpoke
const erc20 = () => kit.asMember.weth
const pool = () => kit.asMember.aaveV3.poolCoreV3
const main = () => kit.asMember.aaveV4.mainSpoke
const bluechip = () => kit.asMember.aaveV4.bluechipSpoke
const me = avatar.address
describe("usdt-alpha-fund mainnet REQUESTS_AGENTS", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  it("approves USDT to the Aave v3 Pool only, no other token and no Spoke", async () => {
    await expect(
      erc20().attach(USDT).approve(poolCoreV3, parseUnits("1", 6))
    ).toBeAllowed()
    await expect(
      erc20().attach(USDT).approve(stranger, parseUnits("1", 6))
    ).toBeForbidden()
    await expect(
      erc20().attach(USDC).approve(poolCoreV3, parseUnits("1", 6))
    ).toBeForbidden()
    await expect(
      erc20().attach(USDT).approve(mainSpoke, parseUnits("1", 6))
    ).toBeForbidden()
  })

  it("supplies and withdraws USDT for the avatar only", async () => {
    await expect(pool().supply(USDT, 1n, me, 0)).toBeAllowed()
    await expect(pool().supply(USDT, 1n, stranger, 0)).toBeForbidden(
      Status.ParameterNotAllowed
    )
    await expect(pool().withdraw(USDT, 1n, me)).toBeAllowed()
    await expect(pool().withdraw(USDT, 1n, stranger)).toBeForbidden(
      Status.ParameterNotAllowed
    )
    await expect(pool().supply(USDC, 1n, me, 0)).toBeForbidden()
  })

  it("never borrows, toggles collateral, claims rewards or reaches Aave v4 / kpk USDT Yield", async () => {
    await expect(pool().borrow(USDT, 1n, 2, 0, me)).toBeForbidden(
      Status.FunctionNotAllowed
    )
    await expect(
      pool().setUserUseReserveAsCollateral(USDT, true)
    ).toBeForbidden(Status.FunctionNotAllowed)
    await expect(
      kit.asMember.aaveV3.incentivesV3.claimRewards([USDT], 1n, me, USDT)
    ).toBeForbidden()
    await expect(
      main().supply(aaveV4MainReserve.usdtCore, 1n, me)
    ).toBeForbidden()
    await expect(
      kit.asMember.morpho.vault.attach(morpho.kpkUsdtYield).deposit(1n, me)
    ).toBeForbidden()
  })
})
