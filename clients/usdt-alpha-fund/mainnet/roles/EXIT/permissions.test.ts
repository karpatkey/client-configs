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
describe("usdt-alpha-fund mainnet EXIT", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  it("withdraws USDT from Aave v3 Core to the avatar only", async () => {
    await expect(pool().withdraw(USDT, 1n, me)).toBeAllowed()
    await expect(pool().withdraw(USDT, 1n, stranger)).toBeForbidden(
      Status.ParameterNotAllowed
    )
    await expect(pool().withdraw(USDC, 1n, me)).toBeForbidden()
  })

  it("withdraws from the two pinned Aave v4 reserves for the avatar only", async () => {
    await expect(
      main().withdraw(aaveV4MainReserve.usdtCore, 1n, me)
    ).toBeAllowed()
    await expect(
      bluechip().withdraw(aaveV4BluechipReserve.usdtPrime, 1n, me)
    ).toBeAllowed()
    await expect(
      main().withdraw(aaveV4MainReserve.usdtCore, 1n, stranger)
    ).toBeForbidden(Status.ParameterNotAllowed)
    await expect(
      bluechip().withdraw(aaveV4BluechipReserve.usdtPrime, 1n, stranger)
    ).toBeForbidden(Status.ParameterNotAllowed)
    await expect(main().withdraw(7, 1n, me)).toBeForbidden()
    await expect(bluechip().withdraw(10, 1n, me)).toBeForbidden()
  })

  it("cannot put funds into any venue: no approve, supply or borrow", async () => {
    for (const spender of [poolCoreV3, mainSpoke, bluechipSpoke]) {
      await expect(
        erc20().attach(USDT).approve(spender, parseUnits("1", 6))
      ).toBeForbidden()
    }
    await expect(pool().supply(USDT, 1n, me, 0)).toBeForbidden(
      Status.FunctionNotAllowed
    )
    await expect(
      main().supply(aaveV4MainReserve.usdtCore, 1n, me)
    ).toBeForbidden(Status.FunctionNotAllowed)
    await expect(
      bluechip().supply(aaveV4BluechipReserve.usdtPrime, 1n, me)
    ).toBeForbidden(Status.FunctionNotAllowed)
    await expect(pool().borrow(USDT, 1n, 2, 0, me)).toBeForbidden(
      Status.FunctionNotAllowed
    )
  })

  it.each([
    ["KPK USDT Prime", morpho.kpkUsdtPrimeV2],
    ["KPK USDT Yield", morpho.kpkUsdtYield],
  ])("withdraws and redeems from %s, never deposits", async (_, address) => {
    const v = () => kit.asMember.morpho.vault.attach(address)
    await expect(v().withdraw(1n, me, me)).toBeAllowed()
    await expect(v().redeem(1n, me, me)).toBeAllowed()
    await expect(v().withdraw(1n, stranger, me)).toBeForbidden()
    await expect(v().redeem(1n, me, stranger)).toBeForbidden()
    await expect(v().deposit(1n, me)).toBeForbidden()
    await expect(erc20().attach(USDT).approve(address, 1n)).toBeForbidden()
  })
})
