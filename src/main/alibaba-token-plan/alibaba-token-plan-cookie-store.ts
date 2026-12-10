import { readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { getSecretStore, hasSecretStore } from '../../shared/secure-storage/secret-store'
import {
  credentialFileExists,
  inCredentialFileOrder,
  writeCredentialEnvelope
} from '../credentials/credential-file-io'
import {
  refuseCredentialSealedElsewhere,
  savedCredentialUnreadable
} from '../credentials/saved-credential-readability'

const ENVELOPE_PREFIX = 'orca-alibaba-token-plan-cookie:v1:'
const ENCRYPTED_PREFIX = `${ENVELOPE_PREFIX}encrypted:`
const Cookie = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .min(1)
    .max(65_536)
    .refine((value) => !/[\r\n]/.test(value) && !value.includes('\0'))
)

export function validateAlibabaTokenPlanCookieInput(raw: unknown): string {
  const result = Cookie.safeParse(raw)
  if (result.success) {
    return result.data
  }
  const code = result.error.issues[0]?.code
  if (code === 'too_big') {
    throw new Error('Cookie is too long')
  }
  if (code === 'custom') {
    throw new Error('Cookie must be a single header value')
  }
  throw new Error('Enter a Cookie header value')
}

function cookiePath(): string {
  return join(homedir(), '.orca', 'alibaba-token-plan-cookie.enc')
}

function storageProtected(): boolean {
  if (!hasSecretStore()) {
    return false
  }
  const store = getSecretStore()
  const sealing = store.describeSealing?.()
  return (
    store.isEncryptionAvailable() &&
    (sealing ? sealing.kind !== 'none' : store.describeProtectionGap() === null)
  )
}

export async function readAlibabaTokenPlanCookie(): Promise<string | null> {
  const path = cookiePath()
  return inCredentialFileOrder(path, async () => {
    try {
      const envelope = await readFile(path, 'utf8')
      if (!envelope.startsWith(ENCRYPTED_PREFIX)) {
        throw new Error('Invalid cookie envelope')
      }
      const data = envelope.slice(ENCRYPTED_PREFIX.length)
      const cipher = Buffer.from(data, 'base64')
      if (cipher.length === 0 || cipher.toString('base64') !== data) {
        throw new Error('Invalid cookie envelope')
      }
      return validateAlibabaTokenPlanCookieInput(getSecretStore().decryptString(cipher))
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return null
      }
      throw new Error('Alibaba Token Plan cookie could not be read')
    }
  })
}

export async function saveAlibabaTokenPlanCookie(cookie: string): Promise<void> {
  const value = validateAlibabaTokenPlanCookieInput(cookie)
  const path = cookiePath()
  return inCredentialFileOrder(path, async () => {
    if (!storageProtected()) {
      throw new Error('Protected storage is unavailable for the Alibaba Token Plan cookie')
    }
    if (
      (await savedCredentialUnreadable({ path, envelopePrefix: ENVELOPE_PREFIX })) ===
      'sealed-elsewhere'
    ) {
      refuseCredentialSealedElsewhere('Alibaba Token Plan cookie')
    }
    try {
      const cipher = getSecretStore().encryptString(value)
      await writeCredentialEnvelope(path, `${ENCRYPTED_PREFIX}${cipher.toString('base64')}`)
    } catch {
      throw new Error('Alibaba Token Plan cookie could not be saved')
    }
  })
}

export async function clearAlibabaTokenPlanCookie(): Promise<void> {
  const path = cookiePath()
  return inCredentialFileOrder(path, async () => {
    try {
      await rm(path, { force: true })
    } catch {
      throw new Error('Alibaba Token Plan cookie could not be removed')
    }
  })
}

export async function hasAlibabaTokenPlanCookie(): Promise<boolean> {
  const path = cookiePath()
  return inCredentialFileOrder(path, () => credentialFileExists(path))
}

export async function getAlibabaTokenPlanCookieStatus(): Promise<{
  cookieConfigured: boolean
  storageProtected: boolean
}> {
  const path = cookiePath()
  return inCredentialFileOrder(path, async () => ({
    cookieConfigured: await credentialFileExists(path),
    storageProtected: storageProtected()
  }))
}
