import { parseUnits } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { contracts } from "@/contracts"
import {
  compoundV3,
  morpho,
  USDC,
  USDT,
  weETH,
  WETH,
  wstETH,
} from "@/addresses/eth"
import {
  aaveV4BluechipReserve as bluechip,
  aaveV4MainReserve as main,
} from "../../addresses"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const mainSpoke = contracts.mainnet.aaveV4.mainSpoke
const spoke = () => kit.asMember.aaveV4.mainSpoke
const bluechipSpoke = () => kit.asMember.aaveV4.bluechipSpoke
const erc20 = () => kit.asMember.weth
const comet = () => kit.asMember.compoundV3.comet.attach(compoundV3.cUSDCv3)
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)

describe("eth-alpha-fund-v2 mainnet EXIT", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v4: repay stablecoin debt, withdraw LST collateral", () => {
    it("approves USDC to the Main Spoke, not to a stranger", async () => {
      await expect(
        erc20().attach(USDC).approve(mainSpoke, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("repays USDC for the avatar only", async () => {
      await expect(
        spoke().repay(main.usdcCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(spoke().repay(main.usdcCore, 1n, stranger)).toBeForbidden()
      await expect(
        bluechipSpoke().repay(bluechip.usdcPrime, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("withdraws wstETH / weETH collateral to the avatar only", async () => {
      await expect(
        spoke().withdraw(main.wstethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(main.weethCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(main.wstethCore, 1n, stranger)
      ).toBeForbidden()
      await expect(
        bluechipSpoke().withdraw(bluechip.wstethPrime, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("never borrows or supplies", async () => {
      await expect(
        spoke().borrow(main.usdcCore, 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
      await expect(
        spoke().supply(main.wstethCore, 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("Compound v3 cUSDCv3", () => {
    it("repays USDC and withdraws LST collateral", async () => {
      await expect(comet().supply(USDC, 1n)).toBeAllowed()
      await expect(comet().withdraw(wstETH, 1n)).toBeAllowed()
      await expect(comet().withdraw(weETH, 1n)).toBeAllowed()
    })

    it("cannot borrow (withdraw USDC) or supply collateral", async () => {
      await expect(comet().withdraw(USDC, 1n)).toBeForbidden()
      await expect(comet().supply(wstETH, 1n)).toBeForbidden()
      await expect(comet().withdraw(USDT, 1n)).toBeForbidden()
    })
  })

  describe("Morpho vaults: withdraw / redeem to the avatar only", () => {
    for (const address of [
      morpho.kpkEthYieldV2,
      morpho.kpkUsdcYieldV2,
      morpho.kpkUsdcYieldRWA,
    ]) {
      it(`redeems from ${address} to the avatar only`, async () => {
        await expect(
          vault(address).redeem(1n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(address).withdraw(1n, avatar.address, avatar.address)
        ).toBeAllowed()
        await expect(
          vault(address).redeem(1n, stranger, avatar.address)
        ).toBeForbidden()
      })

      it(`never deposits into ${address}`, async () => {
        await expect(vault(address).deposit(1n, avatar.address)).toBeForbidden()
      })
    }
  })

  describe("Aave v3 Core and Spark: withdraw to the avatar only", () => {
    for (const [name, pool] of [
      ["Aave v3 Core", () => kit.asMember.aaveV3.poolCoreV3],
      ["Spark", () => kit.asMember.spark.poolV3],
    ] as const) {
      it(`${name}: withdraws WETH, wstETH and weETH to the avatar`, async () => {
        for (const asset of [WETH, wstETH, weETH]) {
          await expect(pool().withdraw(asset, 1n, avatar.address)).toBeAllowed()
        }
      })
      it(`${name}: does not withdraw to a stranger or supply`, async () => {
        await expect(pool().withdraw(WETH, 1n, stranger)).toBeForbidden(
          Status.ParameterNotAllowed
        )
        await expect(pool().supply(WETH, 1n, avatar.address, 0)).toBeForbidden()
      })
    }
  })
})
