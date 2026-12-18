import { id, keccak256, parseUnits, toUtf8Bytes } from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import { cowSwap, USDC, USDT, XAUt } from "@/addresses/eth"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// 3Jane USD3: a Merkl reward token this role deliberately does not sell
const USD3 = "0x056B269Eb1f75477a8666ae8C7fE01b64dD55eCc"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const erc20 = () => kit.asMember.weth
const distributor = () => kit.asMember.merkl.angleDistributor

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
      validTo: Math.round(Date.now() / 1000) + 15 * 60,
      kind: id("sell"),
      partiallyFillable: false,
      sellTokenBalance: id("erc20"),
      buyTokenBalance: id("erc20"),
      appData: keccak256(toUtf8Bytes("TEST")),
    },
    1200,
    0
  )

describe("yo-xaut-carry-fund mainnet HARVESTER", () => {
  beforeAll(async () => {
    // The role pins `users` to the avatar parameter; the test avatar is a local wallet
    await applyPermissions(
      { allowedActions, allowedCalls },
      { ...parameters, avatar: avatar.address }
    )
  })

  describe("Merkl claim", () => {
    it("claims for the avatar only", async () => {
      await expect(
        distributor().claim([avatar.address], [USDC], [1n], [[]])
      ).toBeAllowed()
      await expect(
        distributor().claim([stranger], [USDC], [1n], [[]])
      ).toBeForbidden(Status.OrViolation)
    })
  })

  describe("CowSwap reward tokens -> XAUt", () => {
    it("approves USDC to the GPv2 vault relayer, not to a stranger", async () => {
      await expect(
        erc20()
          .attach(USDC)
          .approve(cowSwap.gpv2VaultRelayer, parseUnits("1", 6))
      ).toBeAllowed()
      await expect(
        erc20().attach(USDC).approve(stranger, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("does not approve a token that is not a reward token", async () => {
      await expect(
        erc20()
          .attach(USD3)
          .approve(cowSwap.gpv2VaultRelayer, parseUnits("1", 6))
      ).toBeForbidden()
      await expect(
        erc20()
          .attach(USDT)
          .approve(cowSwap.gpv2VaultRelayer, parseUnits("1", 6))
      ).toBeForbidden()
    })

    it("signs sell USDC -> XAUt with the avatar as receiver", async () => {
      await expect(cowOrder(USDC, XAUt)).toBeAllowed()
    })

    it("rejects a receiver other than the avatar", async () => {
      await expect(cowOrder(USDC, XAUt, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("rejects a buy token other than XAUt, selling XAUt and selling USD3", async () => {
      await expect(cowOrder(USDC, USDT)).toBeForbidden()
      await expect(cowOrder(XAUt, USDC)).toBeForbidden()
      await expect(cowOrder(USD3, XAUt)).toBeForbidden()
    })
  })
})
