import { describe, expect, it } from 'vitest'
import { shiftDates } from './timeTravel'

describe('shiftDates', () => {
  it('moves days and timestamps, and nothing else', () => {
    const file = {
      started: '2026-12-28',
      cards: { 'q-2026-12-28-143105-1': { due: '2027-01-02', lastAnswered: '2026-12-28T14:31:05.000Z', box: 2 } },
      history: [{ id: 'quiz-1', day: '2026-12-01' }],
      pending: ['2026-12-28-143105'],
      title: 'Flüsse Europas',
    }
    expect(shiftDates(file, -7)).toEqual({
      started: '2026-12-21',
      cards: { 'q-2026-12-28-143105-1': { due: '2026-12-26', lastAnswered: '2026-12-21T14:31:05.000Z', box: 2 } },
      history: [{ id: 'quiz-1', day: '2026-11-24' }],
      pending: ['2026-12-28-143105'],
      title: 'Flüsse Europas',
    })
  })
})
