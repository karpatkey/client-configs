import { AbiCoder } from "ethers"
import { c } from "zodiac-roles-sdk"
import { SessionKey } from "./parameters"

const encode = (
  address: string,
  expiry: number,
  scopes: readonly number[],
  subaccountIds: readonly number[]
) =>
  AbiCoder.defaultAbiCoder().encode(
    ["address", "uint256", "uint256[]", "uint256[]"],
    [address, expiry, scopes, subaccountIds]
  ) as `0x${string}`

/**
 * The two SetSessionKey payloads a pinned key passes: register it with exactly its expiry,
 * scopes and subaccounts, or revoke it (expiry 0, no scopes). abi.encode(address key,
 * uint256 expirySec, uint256[] scopes, uint256[] subaccountIds), compared as whole bytes.
 */
export const sessionKeyPayloads = (key: SessionKey) => ({
  register: encode(key.address, key.expiry, key.scopes, key.subaccountIds),
  revoke: encode(key.address, 0, [], []),
})

/** One whole-bytes equality per payload; passes for any one of them. */
export const sessionKeyCondition = (keys: readonly SessionKey[]) => {
  const [first, second, ...rest] = keys.flatMap((key) => {
    const { register, revoke } = sessionKeyPayloads(key)
    return [c.eq(register), c.eq(revoke)]
  })
  if (!first || !second) throw new Error("no session key to pin")
  return c.or(first, second, ...rest)
}
