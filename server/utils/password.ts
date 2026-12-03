import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const SCRYPT_PREFIX = 'scrypt$'
const KEY_LEN = 64

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(plain, salt, KEY_LEN).toString('hex')
  return `${SCRYPT_PREFIX}${salt}$${derived}`
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (!stored.startsWith(SCRYPT_PREFIX)) return false
  const parts = stored.slice(SCRYPT_PREFIX.length).split('$')
  if (parts.length !== 2) return false
  const [salt, hexHash] = parts
  if (!salt || !hexHash) return false
  const derived = scryptSync(plain, salt, KEY_LEN)
  const storedBuf = Buffer.from(hexHash, 'hex')
  if (derived.length !== storedBuf.length) return false
  return timingSafeEqual(derived, storedBuf)
}
