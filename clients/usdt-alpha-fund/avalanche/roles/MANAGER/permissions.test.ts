import { id, keccak256, toUtf8Bytes } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { USAT, USDC, USDT } from "@/addresses/avax"
import { contracts } from "@/contracts"
import { aaveV4MainReserve as main } from "../../addresses"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// Run on an Avalanche fork (FORK_RPC). The instance avatar is OPEN until the fund is deployed,
// so the test avatar stands in for the Portfolio Safe.
const parameters = { avatar: avatar.address as `0x${string}` }

const stranger = "0x000000000000000000000000000000000000dEaD"
const kyberRouter = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5"
const forexSpoke = "0x6a37776B5E026dBdF043b4F933c323C84DD1B514"
const usdcCoreReserve = 2 // Main Spoke USDC
const usatCoreReserve = 6 // Main Spoke USAT
const relayer = contracts.avalanche.cowSwap.gpv2VaultRelayer
const poolV3Address = contracts.avalanche.aaveV3.poolV3
const mainSpokeAddress = contracts.avalanche.aaveV4.mainSpoke

const erc20 = () => kit.asMember.weth
const poolV3 = () => kit.asMember.aaveV3.poolCoreV3.attach(poolV3Address)
const spoke = () => kit.asMember.aaveV4.mainSpoke.attach(mainSpokeAddress)

const cowOrder = (
  sellToken: string,
  buyToken: string,
  receiver: string = avatar.address,
  buyTokenBalance = id("erc20")
) =>
  kit.asMember.cowSwap.orderSigner.signOrder.delegateCall(
    {
      sellToken,
      buyToken,
      sellAmount: 1000000n,
      buyAmount: 1n,
      feeAmount: 0n,
      receiver,
      validTo: Math.round(Date.now() / 1000) + 30 * 60,
      kind: id("sell"),
      partiallyFillable: false,
      sellTokenBalance: id("erc20"),
      buyTokenBalance,
      appData: keccak256(toUtf8Bytes("TEST")),
    },
    30 * 60,
    0
  )

describe("usdt-alpha-fund avalanche MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Aave v3: USDt only", () => {
    it("approves, supplies and withdraws USDt for the avatar", async () => {
      await expect(
        erc20().attach(USDT).approve(poolV3Address, 1n)
      ).toBeAllowed()
      await expect(poolV3().supply(USDT, 1n, avatar.address, 0)).toBeAllowed()
      await expect(poolV3().withdraw(USDT, 1n, avatar.address)).toBeAllowed()
    })

    it("does not act for a stranger", async () => {
      await expect(poolV3().supply(USDT, 1n, stranger, 0)).toBeForbidden()
      await expect(poolV3().withdraw(USDT, 1n, stranger)).toBeForbidden()
    })

    it("does not borrow, toggle collateral or touch another asset", async () => {
      await expect(
        poolV3().borrow(USDT, 1n, 2, 0, avatar.address)
      ).toBeForbidden()
      await expect(
        poolV3().setUserUseReserveAsCollateral(USDT, true)
      ).toBeForbidden()
      for (const token of [USAT, USDC]) {
        await expect(
          poolV3().supply(token, 1n, avatar.address, 0)
        ).toBeForbidden()
        await expect(
          erc20().attach(token).approve(poolV3Address, 1n)
        ).toBeForbidden()
      }
    })
  })

  describe("Aave v4 Main Spoke: USDt reserve only", () => {
    it("approves, supplies and withdraws USDt for the avatar", async () => {
      await expect(
        erc20().attach(USDT).approve(mainSpokeAddress, 1n)
      ).toBeAllowed()
      await expect(
        spoke().supply(main.usdtCore, 1n, avatar.address)
      ).toBeAllowed()
      await expect(
        spoke().withdraw(main.usdtCore, 1n, avatar.address)
      ).toBeAllowed()
    })

    it("does not act for a stranger", async () => {
      await expect(spoke().supply(main.usdtCore, 1n, stranger)).toBeForbidden()
      await expect(
        spoke().withdraw(main.usdtCore, 1n, stranger)
      ).toBeForbidden()
    })

    it("does not borrow USDt or toggle collateral", async () => {
      await expect(
        spoke().borrow(main.usdtCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        spoke().setUsingAsCollateral(main.usdtCore, true, avatar.address)
      ).toBeForbidden()
    })

    it("does not supply another reserve or use another Spoke", async () => {
      for (const reserve of [usdcCoreReserve, usatCoreReserve]) {
        await expect(
          spoke().supply(reserve, 1n, avatar.address)
        ).toBeForbidden()
      }
      await expect(erc20().attach(USDT).approve(forexSpoke, 1n)).toBeForbidden()
      await expect(
        kit.asMember.aaveV4.mainSpoke
          .attach(forexSpoke)
          .supply(2, 1n, avatar.address)
      ).toBeForbidden()
    })
  })

  describe("CowSwap: sell USAT for USDt only", () => {
    it("approves USAT to the vault relayer and presigns USAT -> USDt", async () => {
      await expect(erc20().attach(USAT).approve(relayer, 1n)).toBeAllowed()
      await expect(cowOrder(USAT, USDT)).toBeAllowed()
    })

    it("does not swap another pair, pay a stranger or pay into a Balancer internal balance", async () => {
      await expect(cowOrder(USAT, USDC)).toBeForbidden()
      await expect(cowOrder(USDT, USAT)).toBeForbidden()
      await expect(cowOrder(USAT, USDT, stranger)).toBeForbidden()
      await expect(
        cowOrder(USAT, USDT, avatar.address, id("internal"))
      ).toBeForbidden()
    })

    it("does not approve USAT or USDt to KyberSwap", async () => {
      for (const token of [USAT, USDT]) {
        await expect(
          erc20().attach(token).approve(kyberRouter, 1n)
        ).toBeForbidden()
      }
    })
  })

  describe("Merkl", () => {
    it("claims for the avatar only", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [avatar.address],
          [USAT],
          [1n],
          [[]]
        )
      ).toBeAllowed()
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [stranger],
          [USAT],
          [1n],
          [[]]
        )
      ).toBeForbidden()
    })
  })
})
