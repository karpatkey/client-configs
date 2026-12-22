import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { avatar } from "@/test/wallets"
import { morpho, USDT } from "@/addresses/eth"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const usdt = () => kit.asMember.weth.attach(USDT)
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)
const me = () => avatar.address
const usdtYield = morpho.kpkUsdtYield

describe("usd-alpha-fund mainnet EXIT - Morpho Vault KPK USDT Yield", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  it("withdraws to the avatar, from the avatar only", async () => {
    await expect(vault(usdtYield).withdraw(1n, me(), me())).toBeAllowed()
    await expect(vault(usdtYield).withdraw(1n, stranger, me())).toBeForbidden(
      Status.ParameterNotAllowed
    )
    await expect(vault(usdtYield).withdraw(1n, me(), stranger)).toBeForbidden(
      Status.ParameterNotAllowed
    )
  })

  it("redeems to the avatar, from the avatar only", async () => {
    await expect(vault(usdtYield).redeem(1n, me(), me())).toBeAllowed()
    await expect(vault(usdtYield).redeem(1n, stranger, me())).toBeForbidden(
      Status.ParameterNotAllowed
    )
    await expect(vault(usdtYield).redeem(1n, me(), stranger)).toBeForbidden(
      Status.ParameterNotAllowed
    )
  })

  it("force deallocates on behalf of the avatar only", async () => {
    await expect(
      vault(usdtYield).forceDeallocate(stranger, "0x", 1n, me())
    ).toBeAllowed()
    await expect(
      vault(usdtYield).forceDeallocate(stranger, "0x", 1n, stranger)
    ).toBeForbidden(Status.ParameterNotAllowed)
  })

  it("cannot approve USDT to, deposit into or mint on the vault", async () => {
    await expect(usdt().approve(usdtYield, parseUnits("1", 6))).toBeForbidden()
    await expect(vault(usdtYield).deposit(1n, me())).toBeForbidden(
      Status.FunctionNotAllowed
    )
    await expect(vault(usdtYield).mint(1n, me())).toBeForbidden(
      Status.FunctionNotAllowed
    )
  })

  it("forbids a USDT vault the role does not hold", async () => {
    await expect(
      vault(morpho.kpkUsdtPrimeV1).withdraw(1n, me(), me())
    ).toBeForbidden(Status.TargetAddressNotAllowed)
  })
})
