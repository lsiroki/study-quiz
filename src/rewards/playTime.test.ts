import { describe, expect, it } from 'vitest'
import { playSeconds } from './playTime'

describe('playSeconds', () => {
  it('gives a minute per star and nothing without stars', () => {
    expect([0, 1, 2, 3].map(playSeconds)).toEqual([0, 60, 120, 180])
    expect(playSeconds(-1)).toBe(0)
  })
})
