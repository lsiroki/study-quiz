import { describe, expect, it } from 'vitest'
import { checkPin, hashPin, isPin } from './pin'

describe('PIN', () => {
  it('takes exactly four digits', () => {
    expect(isPin('0420')).toBe(true)
    expect(isPin('042')).toBe(false)
    expect(isPin('04201')).toBe(false)
    expect(isPin('04a0')).toBe(false)
    expect(isPin(' 0420')).toBe(false)
  })

  it('keeps a salted hash, not the PIN, and checks against it', async () => {
    const stored = await hashPin('0420')
    // Only a fixed-length hex salt and hash: no other field could carry the PIN. (A substring check
    // for '0420' would fail by chance, since random hex contains any four digits now and then.)
    expect(Object.keys(stored).sort()).toEqual(['hash', 'salt'])
    expect(stored.salt).toMatch(/^[0-9a-f]{32}$/)
    expect(stored.hash).toMatch(/^[0-9a-f]{64}$/)
    // The hash is SHA-256 of `<salt>:<pin>`, computed here independently of pin.ts.
    const expected = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${stored.salt}:0420`))
    expect(stored.hash).toBe([...new Uint8Array(expected)].map((b) => b.toString(16).padStart(2, '0')).join(''))
    expect(await checkPin('0420', stored)).toBe(true)
    expect(await checkPin('0421', stored)).toBe(false)
    expect(await checkPin('', stored)).toBe(false)
  })

  it('gives the same PIN a different hash with another salt', async () => {
    const a = await hashPin('1234')
    const b = await hashPin('1234')
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
    expect(await hashPin('1234', a.salt)).toEqual(a)
  })

  it('refuses to hash anything but a PIN', async () => {
    await expect(hashPin('12')).rejects.toThrow()
  })
})
