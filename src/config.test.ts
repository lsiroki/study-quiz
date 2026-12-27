import { describe, expect, it } from 'vitest'
import { appMode, isDemoMode } from './config'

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

describe('appMode', () => {
  it('runs on Google with a client ID', () => {
    expect(appMode('', 'client-id', false)).toBe('google')
    expect(appMode('', '', false)).toBe('demo')
  })

  it('runs against the simulated Google with ?google=fake, on the development server only', () => {
    expect(appMode('?google=fake', '', true)).toBe('fake-google')
    expect(appMode('?google=fake', 'client-id', false)).toBe('google')
    expect(appMode('?google=fake', '', false)).toBe('demo')
    expect(appMode('?google=fake&demo', '', true)).toBe('demo')
  })
})
