import { describe, expect, it } from 'vitest'
import { planBatches, share } from './batches'

const file = (size: number) => ({ data: { size } })

describe('planBatches', () => {
  it('keeps a small upload in one request with every question', () => {
    const batches = planBatches([file(300), file(400), file(500)], 30, 10_000)
    expect(batches).toEqual([{ files: [file(300), file(400), file(500)], start: 0, count: 30 }])
  })

  it('splits a large upload in order and shares the questions out by size', () => {
    const files = [file(6), file(4), file(5), file(5)]
    const batches = planBatches(files, 30, 10)
    expect(batches.map((b) => b.files.length)).toEqual([2, 2])
    expect(batches.map((b) => b.start)).toEqual([0, 2])
    expect(batches.map((b) => b.count)).toEqual([15, 15])
  })

  it('gives a file larger than a request a batch of its own', () => {
    const batches = planBatches([file(3), file(20), file(3)], 30, 10)
    expect(batches.map((b) => b.files.map((f) => f.data.size))).toEqual([[3], [20], [3]])
    expect(batches.reduce((sum, b) => sum + b.count, 0)).toBe(30)
  })
})

describe('share', () => {
  it('adds up to the total', () => {
    expect(share(30, [1, 1, 1])).toEqual([10, 10, 10])
    expect(share(30, [2, 1]).reduce((a, b) => a + b)).toBe(30)
    expect(share(10, [1, 1, 1])).toEqual([4, 3, 3])
  })

  it('gives every part at least one while the total allows', () => {
    expect(share(5, [100, 1, 1])).toEqual([3, 1, 1])
    expect(share(0, [1, 2])).toEqual([0, 0])
  })
})
