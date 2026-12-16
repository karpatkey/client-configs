import {
  id,
  keccak256,
  parseEther,
  toUtf8Bytes,
  ZeroAddress,
  ZeroHash,
} from "ethers"
import { applyPermissions } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import kit from "@/test/kit"
import { Status } from "@/test/types"
import {
  cowSwap,
  morpho,
  stETH,
  USDC,
  weETH,
  WETH,
  wstETH,
} from "@/addresses/eth"
import { parameters } from "../../instances/sub_prod"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// An address that is neither the avatar nor a scoped spender
const stranger = "0x000000000000000000000000000000000000dEaD"

const erc20 = () => kit.asMember.weth
const vault = (address: string) => kit.asMember.morpho.vault.attach(address)

// The sweeper's CoW appData: keccak256 of the exact JSON kpk-agents weth_wsteth_sweep
// build_app_data() returns. Hashed here rather than copied, so a typo in the pinned value in
// _actions.ts fails the allowed cases.
const appDataJson = (metadata: object) =>
  JSON.stringify({
    version: "1.11.0",
    appCode: "WethWstethSweep",
    environment: "production",
    metadata,
  })
const sweeperAppData = keccak256(
  toUtf8Bytes(appDataJson({ source: "kpk_agents_weth_wsteth_sweep" }))
)

const cowOrder = (
  sellToken: string,
  buyToken: string,
  kind = "sell",
  receiver: string = avatar.address,
  feeAmountBP = 0,
  appData: string = sweeperAppData
) =>
  kit.asMember.cowSwap.orderSigner.signOrder.delegateCall(
    {
      sellToken,
      buyToken,
      sellAmount: parseEther("1"),
      buyAmount: 1n,
      feeAmount: 0n,
      receiver,
      validTo: Math.round(Date.now() / 1000) + 30 * 60,
      kind: id(kind),
      partiallyFillable: false,
      sellTokenBalance: id("erc20"),
      buyTokenBalance: id("erc20"),
      appData,
    },
    30 * 60,
    feeAmountBP
  )

describe("eth-alpha-fund-v2 mainnet SWEEPER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("A - CowSwap WETH -> wstETH, one way", () => {
    it("approves WETH to the GPv2 vault relayer, and no other token or spender", async () => {
      await expect(
        erc20().attach(WETH).approve(cowSwap.gpv2VaultRelayer, parseEther("1"))
      ).toBeAllowed()
      await expect(
        erc20().attach(WETH).approve(cowSwap.gpv2VaultRelayer, 0n)
      ).toBeAllowed()
      await expect(
        erc20().attach(wstETH).approve(cowSwap.gpv2VaultRelayer, 1n)
      ).toBeForbidden()
      await expect(
        erc20().attach(WETH).approve(stranger, parseEther("1"))
      ).toBeForbidden()
    })

    it("signs WETH -> wstETH sell and buy orders (delegatecall) and can cancel them", async () => {
      await expect(cowOrder(WETH, wstETH)).toBeAllowed()
      await expect(cowOrder(WETH, wstETH, "buy")).toBeAllowed()
      await expect(
        kit.asMember.cowSwap.orderSigner.unsignOrder.delegateCall({
          sellToken: WETH,
          buyToken: wstETH,
          sellAmount: parseEther("1"),
          buyAmount: 1n,
          feeAmount: 0n,
          receiver: avatar.address,
          validTo: Math.round(Date.now() / 1000) + 30 * 60,
          kind: id("sell"),
          partiallyFillable: false,
          sellTokenBalance: id("erc20"),
          buyTokenBalance: id("erc20"),
          appData: keccak256(toUtf8Bytes("TEST")),
        })
      ).toBeAllowed()
    })

    it("signs only with the sweeper's pinned appData: no partner fee, no other appData", async () => {
      await expect(
        cowOrder(WETH, wstETH, "sell", avatar.address, 0, sweeperAppData)
      ).toBeAllowed()
      // Same document plus a 1% CoW partner fee to a third party
      const withPartnerFee = keccak256(
        toUtf8Bytes(
          appDataJson({
            partnerFee: { volumeBps: 100, recipient: stranger },
            source: "kpk_agents_weth_wsteth_sweep",
          })
        )
      )
      await expect(
        cowOrder(WETH, wstETH, "sell", avatar.address, 0, withPartnerFee)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        cowOrder(WETH, wstETH, "buy", avatar.address, 0, ZeroHash)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        cowOrder(
          WETH,
          wstETH,
          "sell",
          avatar.address,
          0,
          keccak256(toUtf8Bytes("TEST"))
        )
      ).toBeForbidden(Status.ParameterNotAllowed)
    })

    it("forbids wstETH -> WETH, any other pair, a third-party receiver and a fee", async () => {
      await expect(cowOrder(wstETH, WETH)).toBeForbidden()
      await expect(cowOrder(WETH, stETH)).toBeForbidden()
      await expect(cowOrder(WETH, weETH)).toBeForbidden()
      await expect(cowOrder(WETH, USDC)).toBeForbidden()
      await expect(cowOrder(stETH, wstETH)).toBeForbidden()
      await expect(cowOrder(WETH, wstETH, "sell", stranger)).toBeForbidden()
      await expect(
        cowOrder(WETH, wstETH, "sell", avatar.address, 1)
      ).toBeForbidden()
    })
  })

  describe("B - Lido mint: WETH -> ETH -> stETH -> wstETH", () => {
    it("unwraps WETH", async () => {
      await expect(kit.asMember.weth.withdraw(1n)).toBeAllowed()
    })

    it("stakes ETH at Lido with the zero referral, sending ETH", async () => {
      await expect(
        kit.asMember.lido.stEth.submit(ZeroAddress, { value: 1n })
      ).toBeAllowed()
    })

    it("approves stETH to wstETH and wraps", async () => {
      await expect(
        kit.asMember.lido.stEth.approve(wstETH, parseEther("1"))
      ).toBeAllowed()
      await expect(kit.asMember.lido.wstEth.wrap(1n)).toBeAllowed()
    })

    it("forbids a referral, WETH wrap, unwrap, the withdrawal queue and stETH approvals to others", async () => {
      await expect(
        kit.asMember.lido.stEth.submit(stranger, { value: 1n })
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(kit.asMember.weth.deposit({ value: 1n })).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(kit.asMember.lido.wstEth.unwrap(1n)).toBeForbidden(
        Status.FunctionNotAllowed
      )
      await expect(
        kit.asMember.lido.unstEth.requestWithdrawals([1n], avatar.address)
      ).toBeForbidden(Status.TargetAddressNotAllowed)
      await expect(
        kit.asMember.lido.stEth.approve(stranger, parseEther("1"))
      ).toBeForbidden()
      await expect(
        kit.asMember.lido.stEth.transfer(stranger, 1n)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("C - Morpho Vault kpk ETH Yield v2", () => {
    const v = morpho.kpkEthYieldV2

    it("approves WETH to the vault, deposits, withdraws and redeems for the avatar", async () => {
      await expect(
        erc20().attach(WETH).approve(v, parseEther("1"))
      ).toBeAllowed()
      await expect(vault(v).deposit(1n, avatar.address)).toBeAllowed()
      await expect(
        vault(v).withdraw(1n, avatar.address, avatar.address)
      ).toBeAllowed()
      await expect(
        vault(v).redeem(1n, avatar.address, avatar.address)
      ).toBeAllowed()
    })

    it("forbids a third-party receiver or owner", async () => {
      await expect(vault(v).deposit(1n, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(
        vault(v).withdraw(1n, stranger, avatar.address)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        vault(v).withdraw(1n, avatar.address, stranger)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(vault(v).redeem(1n, stranger, avatar.address)).toBeForbidden(
        Status.ParameterNotAllowed
      )
      await expect(vault(v).redeem(1n, avatar.address, stranger)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })

    it("forbids other vaults, forceDeallocate and approvals to other vaults", async () => {
      for (const other of [
        morpho.kpkEthPrimeV2,
        morpho.kpkEthYieldV1,
        morpho.kpkUsdcYieldV2,
      ]) {
        await expect(vault(other).deposit(1n, avatar.address)).toBeForbidden(
          Status.TargetAddressNotAllowed
        )
        await expect(
          erc20().attach(WETH).approve(other, parseEther("1"))
        ).toBeForbidden()
      }
      await expect(
        vault(v).forceDeallocate(stranger, "0x", 1n, avatar.address)
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })
})
