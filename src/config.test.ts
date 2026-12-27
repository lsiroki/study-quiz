import { describe, expect, it } from 'vitest'
import { isDemoMode } from './config'

describe('isDemoMode', () => {
  it('is on without a Google client ID', () => {
    expect(isDemoMode('', '')).toBe(true)
  })

  it('is on with ?demo even when Google is configured', () => {
    expect(isDemoMode('?demo', 'client-id')).toBe(true)
  })

  it('is off when Google is configured and ?demo is absent', () => {
    expect(isDemoMode('?x=1', 'client-id')).toBe(false)
  })
})
