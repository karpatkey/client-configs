import { id, keccak256, toUtf8Bytes } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import {
  cowSwap,
  MORPHO,
  stETH,
  USDC,
  weETH,
  WETH,
  wstETH,
  YB,
} from "@/addresses/eth"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

const stranger = "0x000000000000000000000000000000000000dEaD"

const erc20 = () => kit.asMember.weth

const cowOrder = (
  sellToken: string,
  buyToken: string,
  receiver: string = avatar.address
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
      buyTokenBalance: id("erc20"),
      appData: keccak256(toUtf8Bytes("TEST")),
    },
    30 * 60,
    0
  )

describe("eth-alpha-fund-v2 mainnet HARVESTER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("Merkl", () => {
    it("claims rewards for the avatar", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [parameters.avatar],
          [MORPHO],
          [1n],
          [[]]
        )
      ).toBeAllowed()
    })

    it("cannot claim for a third party", async () => {
      await expect(
        kit.asMember.merkl.angleDistributor.claim(
          [stranger],
          [MORPHO],
          [1n],
          [[]]
        )
      ).toBeForbidden()
    })
  })

  describe("YieldBasis yb-WETH gauge", () => {
    const gauge = () => kit.asMember.yieldBasis.ybWethGauge

    it("claims YB to the avatar", async () => {
      await expect(
        gauge()["claim(address,address)"](YB, parameters.avatar)
      ).toBeAllowed()
    })

    it("does not claim to a stranger, claim another token, stake or unstake", async () => {
      await expect(
        gauge()["claim(address,address)"](YB, stranger)
      ).toBeForbidden()
      await expect(
        gauge()["claim(address,address)"](WETH, parameters.avatar)
      ).toBeForbidden()
      await expect(gauge().deposit(1n, parameters.avatar)).toBeForbidden()
      await expect(
        gauge().withdraw(1n, parameters.avatar, parameters.avatar)
      ).toBeForbidden()
    })
  })

  describe("CowSwap (defi-kit): sell YB for WETH only", () => {
    it("claims YB, approves it to the vault relayer and sells it for WETH", async () => {
      await expect(
        kit.asMember.yieldBasis.ybWethGauge["claim(address,address)"](
          YB,
          parameters.avatar
        )
      ).toBeAllowed()
      await expect(
        erc20().attach(YB).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeAllowed()
      await expect(cowOrder(YB, WETH)).toBeAllowed()
    })

    it("does not buy YB or sell it for anything but WETH", async () => {
      await expect(cowOrder(WETH, YB)).toBeForbidden()
      await expect(cowOrder(YB, USDC)).toBeForbidden()
      await expect(cowOrder(YB, wstETH)).toBeForbidden()
    })

    it("does not pay a stranger", async () => {
      await expect(cowOrder(YB, WETH, stranger)).toBeForbidden()
    })

    it("does not sell or approve WETH, the LSTs or MORPHO", async () => {
      for (const token of [WETH, stETH, wstETH, weETH, MORPHO]) {
        await expect(cowOrder(token, WETH)).toBeForbidden()
        await expect(
          erc20().attach(token).approve(cowSwap.gpv2VaultRelayer, 1n)
        ).toBeForbidden()
      }
    })
  })
})
