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
const relayer = contracts.avalanche.cowSwap.gpv2VaultRelayer

const erc20 = () => kit.asMember.weth

const order = (sellToken: string, buyToken: string, receiver: string) => ({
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
  buyTokenBalance: id("erc20"),
  appData: keccak256(toUtf8Bytes("TEST")),
})

const cowOrder = (
  sellToken: string,
  buyToken: string,
  receiver: string = avatar.address,
  feeAmountBP = 0
) =>
  kit.asMember.cowSwap.orderSigner.signOrder.delegateCall(
    order(sellToken, buyToken, receiver),
    30 * 60,
    feeAmountBP
  )

describe("usdt-alpha-fund avalanche HARVESTER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Merkl", () => {
    it("claims rewards for the avatar", async () => {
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
          [avatar.address, avatar.address],
          [USAT, USDT],
          [1n, 1n],
          [[], []]
        )
      ).toBeAllowed()
    })

    it("cannot claim for a third party", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [stranger],
          [USAT],
          [1n],
          [[]]
        )
      ).toBeForbidden()
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [avatar.address, stranger],
          [USAT, USAT],
          [1n, 1n],
          [[], []]
        )
      ).toBeForbidden()
    })
  })

  describe("CowSwap: sell USAT for USDt only", () => {
    it("approves USAT to the vault relayer, presigns USAT -> USDt and unsigns", async () => {
      await expect(erc20().attach(USAT).approve(relayer, 1n)).toBeAllowed()
      await expect(cowOrder(USAT, USDT)).toBeAllowed()
      await expect(
        kit.asMember.cowSwap.orderSigner.unsignOrder.delegateCall(
          order(USAT, USDT, avatar.address)
        )
      ).toBeAllowed()
    })

    it("does not buy anything but USDt or sell anything but USAT", async () => {
      await expect(cowOrder(USAT, USDC)).toBeForbidden()
      await expect(cowOrder(USDT, USAT)).toBeForbidden()
      await expect(cowOrder(USDT, USDC)).toBeForbidden()
    })

    it("does not pay a stranger or allow a fee", async () => {
      await expect(cowOrder(USAT, USDT, stranger)).toBeForbidden()
      await expect(cowOrder(USAT, USDT, avatar.address, 1)).toBeForbidden()
    })

    it("does not pull from or pay into a Balancer internal balance", async () => {
      for (const leg of ["sellTokenBalance", "buyTokenBalance"]) {
        await expect(
          kit.asMember.cowSwap.orderSigner.signOrder.delegateCall(
            { ...order(USAT, USDT, avatar.address), [leg]: id("internal") },
            30 * 60,
            0
          )
        ).toBeForbidden()
      }
    })

    it("cannot presign by plain call: the signer is delegatecall-only", async () => {
      await expect(
        kit.asMember.cowSwap.orderSigner.signOrder(
          order(USAT, USDT, avatar.address),
          30 * 60,
          0
        )
      ).toRevert()
    })

    it("does not approve USAT to KyberSwap or a stranger, nor USDt to the relayer", async () => {
      await expect(
        erc20().attach(USAT).approve(kyberRouter, 1n)
      ).toBeForbidden()
      await expect(erc20().attach(USAT).approve(stranger, 1n)).toBeForbidden()
      await expect(erc20().attach(USDT).approve(relayer, 1n)).toBeForbidden()
    })
  })

  describe("Aave", () => {
    it("has no Aave access", async () => {
      const spoke = kit.asMember.aaveV4.mainSpoke.attach(
        contracts.avalanche.aaveV4.mainSpoke
      )
      await expect(
        spoke.supply(main.usdtCore, 1n, avatar.address)
      ).toBeForbidden()
      await expect(
        spoke.withdraw(main.usdtCore, 1n, avatar.address)
      ).toBeForbidden()
    })
  })
})
