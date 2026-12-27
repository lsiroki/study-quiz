/**
 * The parent area's 4-digit PIN (W6). It keeps curious children out of the parent area; it is not
 * security (D-3): the hash lives in the child's own Drive, and 10 000 PINs are tried in no time.
 * `app.json` keeps only a salted SHA-256 hash, so the PIN itself is not readable there.
 */
export interface PinHash {
  /** Random, hex. */
  salt: string
  /** SHA-256 of `<salt>:<pin>`, hex. */
  hash: string
}

export const PIN_LENGTH = 4

export const isPin = (value: string): boolean => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(value)

const hex = (bytes: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

async function digest(salt: string, pin: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`)))
}

export async function hashPin(pin: string, salt: string = hex(crypto.getRandomValues(new Uint8Array(16)))): Promise<PinHash> {
  if (!isPin(pin)) throw new Error('A PIN is 4 digits')
  return { salt, hash: await digest(salt, pin) }
}

export async function checkPin(pin: string, stored: PinHash): Promise<boolean> {
  return isPin(pin) && (await digest(stored.salt, pin)) === stored.hash
}
