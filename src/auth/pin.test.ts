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
    expect(stored.salt).toMatch(/^[0-9a-f]{32}$/)
    expect(stored.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(stored)).not.toContain('0420')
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
