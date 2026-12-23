import { AbiCoder, Interface, parseEther, toBeHex } from "ethers"
import { ContractFactories, KnownContracts } from "@gnosis-guild/zodiac"
import { applyPermissions, execThroughRole } from "@/test/helpers"
import { avatar } from "@/test/wallets"
import { getRolesMod, testRoleKey } from "@/test/rolesMod"
import { Status } from "@/test/types"
import { derive, layerZero, allowanceKey } from "../../addresses"
import { parameters as livParameters } from "../../instances/main_stage"
import { sessionKeyPayloads } from "../../sessionKeys"
import allowedCalls from "./permissions/calls"
import allowedActions from "./permissions/_actions"

// The test Roles mod's avatar is the test wallet, so every "avatar" pin is checked against it
const parameters = { ...livParameters, avatar: avatar.address as `0x${string}` }

const stranger = "0x000000000000000000000000000000000000dEaD"
const WETH_LABEL = "0xE201fCEfD4852f96810C069f66560dc25B2C7A55"
const ownSubaccount = 122118
const foreignSubaccount = 123118
const maxFee = parameters.maxWithdrawFeeUsdE18

const manager = new Interface([
  "function depositToNewSubaccount(address asset, uint256 amount, uint32 managerId, address owner)",
  "function deposit(address asset, uint256 amount, uint64 subaccountId, address fallbackRecipient)",
  "function withdraw((uint64 subaccountId, address protocolAsset, uint128 maxFeeUsdE18, address recipient, uint128 amountInUnderlying, bool forceBatch) params) payable",
  "function submit(uint64 actionType, bytes data)",
])
const token = new Interface([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function send((uint32 dstEid, bytes32 to, uint256 amountLD, uint256 minAmountLD, bytes extraOptions, bytes composeMsg, bytes oftCmd) sendParam, (uint256 nativeFee, uint256 lzTokenFee) fee, address refundAddress) payable returns (tuple(bytes32,uint64,tuple(uint256,uint256)), tuple(uint256,uint256))",
])

// Same decoding as the repo's kit proxy: a Roles revert is rethrown with the Roles ABI so that toBeForbidden can read its status
const rolesInterface =
  ContractFactories[KnownContracts.ROLES_V2].createInterface()
const throughRole = async (to: string, data: string, value = 0n) => {
  try {
    return await execThroughRole({
      to: to as `0x${string}`,
      data: data as `0x${string}`,
      value: value ? (toBeHex(value) as `0x${string}`) : undefined,
    })
  } catch (error: any) {
    let root = error
    while (root.error && !root.data && !root.errorSignature) root = root.error
    if (root.data && !root.errorSignature) {
      throw rolesInterface.makeError(root.data, root.transaction)
    }
    throw error
  }
}
const toActionManager = (data: string, value = 0n) =>
  throughRole(derive.actionManager, data, value)
const toOft = (data: string, value = 0n) =>
  throughRole(derive.hypeOft, data, value)

const pad32 = (a: string) =>
  ("0x" + a.slice(2).padStart(64, "0")) as `0x${string}`
const send = (
  over: {
    to?: string
    dst?: number
    extra?: string
    compose?: string
    cmd?: string
    refund?: string
    lz?: bigint
  } = {}
) =>
  token.encodeFunctionData("send", [
    [
      over.dst ?? layerZero.hyperEvmEid,
      over.to ?? pad32(avatar.address),
      1n,
      0n,
      over.extra ?? "0x",
      over.compose ?? "0x",
      over.cmd ?? "0x",
    ],
    [parseEther("0.01"), over.lz ?? 0n],
    over.refund ?? avatar.address,
  ])
const withdraw = (
  o: {
    sub?: number
    asset?: string
    fee?: bigint
    to?: string
    force?: boolean
  } = {}
) =>
  manager.encodeFunctionData("withdraw", [
    [
      o.sub ?? ownSubaccount,
      o.asset ?? derive.hypeLabel,
      o.fee ?? maxFee,
      o.to ?? avatar.address,
      1n,
      o.force ?? false,
    ],
  ])
const deposit = (
  o: { asset?: string; amount?: bigint; sub?: number; to?: string } = {}
) =>
  manager.encodeFunctionData("deposit", [
    o.asset ?? derive.hypeLabel,
    o.amount ?? 1n,
    o.sub ?? ownSubaccount,
    o.to ?? avatar.address,
  ])
const WITHDRAWAL_FEE = parseEther("0.002")

const setDepositAllowance = async (balance: bigint) => {
  const tx = await (
    await getRolesMod()
  ).setAllowance(allowanceKey.hypeDeriveDeposit, balance, balance, 0, 0, 0)
  await tx.wait()
}

describe("hype-split-stage-fund mainnet MANAGER", () => {
  beforeAll(async () => {
    await applyPermissions({ allowedActions, allowedCalls }, parameters)
  })

  describe("HYPE OFT approve", () => {
    it("approves the ActionManager and no other spender", async () => {
      await expect(
        toOft(token.encodeFunctionData("approve", [derive.actionManager, 1n]))
      ).toBeAllowed()
      await expect(
        toOft(token.encodeFunctionData("approve", [stranger, 1n]))
      ).toBeForbidden(Status.ParameterNotAllowed)
    })
    it("cannot transfer the token", async () => {
      await expect(
        toOft(token.encodeFunctionData("transfer", [stranger, 1n]))
      ).toBeForbidden(Status.FunctionNotAllowed)
    })
  })

  describe("HYPE OFT send to HyperEVM", () => {
    it("sends to the avatar on HyperEVM with the avatar as refund address", async () => {
      await expect(toOft(send(), parseEther("0.01"))).toBeAllowed()
    })
    it("refuses another receiver, destination, option bytes, compose message, command, refund address or LZ-token fee", async () => {
      for (const over of [
        { to: pad32(stranger) },
        { dst: 30101 },
        { extra: "0x0003" },
        { compose: "0x1234" },
        { cmd: "0x01" },
        { refund: stranger },
        { lz: 1n },
      ]) {
        await expect(toOft(send(over), parseEther("0.01"))).toBeForbidden(
          Status.ParameterNotAllowed
        )
      }
    })
  })

  describe("Derive deposit", () => {
    beforeAll(async () => setDepositAllowance(parseEther("120")))
    it("deposits HYPE into the fund's own subaccount, refunds to the avatar", async () => {
      await expect(toActionManager(deposit())).toBeAllowed()
    })
    it("refuses another subaccount, asset label or refund recipient", async () => {
      await expect(
        toActionManager(deposit({ sub: foreignSubaccount }))
      ).toBeForbidden()
      await expect(
        toActionManager(deposit({ asset: derive.usdcLabel }))
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(toActionManager(deposit({ to: stranger }))).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })
    it("is metered by the HYPE_DERIVE_DEPOSIT allowance", async () => {
      await setDepositAllowance(parseEther("1"))
      await expect(
        toActionManager(deposit({ amount: parseEther("1") }))
      ).toBeAllowed()
      await expect(
        toActionManager(deposit({ amount: parseEther("1") + 1n }))
      ).toBeForbidden(Status.AllowanceExceeded)
    })
  })

  describe("Derive withdraw", () => {
    it("withdraws HYPE from the fund's subaccount to the avatar, fee at the ceiling", async () => {
      await expect(toActionManager(withdraw(), WITHDRAWAL_FEE)).toBeAllowed()
    })
    it("refuses another recipient, subaccount, fee above the ceiling, forceBatch and unlisted assets", async () => {
      await expect(
        toActionManager(withdraw({ to: stranger }), WITHDRAWAL_FEE)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        toActionManager(withdraw({ sub: foreignSubaccount }), WITHDRAWAL_FEE)
      ).toBeForbidden()
      await expect(
        toActionManager(withdraw({ fee: maxFee + 1n }), WITHDRAWAL_FEE)
      ).toBeForbidden(Status.ParameterGreaterThanAllowed)
      await expect(
        toActionManager(withdraw({ force: true }), WITHDRAWAL_FEE)
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        toActionManager(withdraw({ asset: WETH_LABEL }), WITHDRAWAL_FEE)
      ).toBeForbidden()
    })
    it("may also withdraw USDC", async () => {
      await expect(
        toActionManager(withdraw({ asset: derive.usdcLabel }), WITHDRAWAL_FEE)
      ).toBeAllowed()
    })
  })

  describe("Derive depositToNewSubaccount", () => {
    beforeAll(async () => setDepositAllowance(parseEther("120")))
    it("opens a portfolio-margin subaccount owned by the avatar", async () => {
      await expect(
        toActionManager(
          manager.encodeFunctionData("depositToNewSubaccount", [
            derive.hypeLabel,
            1n,
            derive.portfolioManagerId,
            avatar.address,
          ])
        )
      ).toBeAllowed()
    })
    it("refuses another owner or manager id", async () => {
      await expect(
        toActionManager(
          manager.encodeFunctionData("depositToNewSubaccount", [
            derive.hypeLabel,
            1n,
            derive.portfolioManagerId,
            stranger,
          ])
        )
      ).toBeForbidden(Status.ParameterNotAllowed)
      await expect(
        toActionManager(
          manager.encodeFunctionData("depositToNewSubaccount", [
            derive.hypeLabel,
            1n,
            7,
            avatar.address,
          ])
        )
      ).toBeForbidden(Status.ParameterNotAllowed)
    })
  })

  describe("Derive SetSessionKey (action 51)", () => {
    const submit = (
      payload: string,
      type: number = derive.actionTypeSetSessionKey
    ) => toActionManager(manager.encodeFunctionData("submit", [type, payload]))
    const pinned = parameters.sessionKeys
    it("registers and revokes each pinned key by its whole payload", async () => {
      for (const key of pinned) {
        const { register, revoke } = sessionKeyPayloads(key)
        await expect(submit(register)).toBeAllowed()
        await expect(submit(revoke)).toBeAllowed()
      }
    })
    it("refuses a key, expiry, scope or subaccount that is not pinned, trailing bytes and other action types", async () => {
      const key = pinned[0]!
      const enc = (
        a: string,
        e: number,
        s: readonly number[],
        sub: readonly number[]
      ) =>
        AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "uint256[]", "uint256[]"],
          [a, e, s, sub]
        )
      await expect(
        submit(enc(stranger, key.expiry, key.scopes, key.subaccountIds))
      ).toBeForbidden(Status.OrViolation)
      await expect(
        submit(
          enc(key.address, key.expiry + 86400, key.scopes, key.subaccountIds)
        )
      ).toBeForbidden(Status.OrViolation)
      await expect(
        submit(
          enc(key.address, key.expiry, [...key.scopes, 12], key.subaccountIds)
        )
      ).toBeForbidden(Status.OrViolation)
      await expect(
        submit(
          enc(key.address, key.expiry, key.scopes, [...key.subaccountIds, 999])
        )
      ).toBeForbidden(Status.OrViolation)
      await expect(
        submit(sessionKeyPayloads(key).register + "00")
      ).toBeForbidden(Status.OrViolation)
      await expect(submit(sessionKeyPayloads(key).register, 49)).toBeForbidden(
        Status.ParameterNotAllowed
      )
    })
  })
})
