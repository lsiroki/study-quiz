import { describe, expect, it } from 'vitest'
import { fitWithin } from './images'

describe('fitWithin', () => {
  it('scales the long side down to 2000 px, keeping the proportions', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 })
  })

  it('never scales up', () => {
    expect(fitWithin(1200, 800)).toEqual({ width: 1200, height: 800 })
    expect(fitWithin(2000, 10)).toEqual({ width: 2000, height: 10 })
  })
})
