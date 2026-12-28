import { describe, expect, it } from 'vitest'
import { dropDuplicates, isDuplicate } from './duplicates'
import type { Question } from './model'

const base = { difficulty: 1 as const, explanation: '', createdAt: '2026-12-20T00:00:00Z' }
const mc = (id: string, prompt: string, choices: string[], answer: number): Question => ({ ...base, id, type: 'mc', prompt, choices, answer })
const tf = (id: string, prompt: string, answer = true): Question => ({ ...base, id, type: 'tf', prompt, answer })
const fill = (id: string, prompt: string, accepted: string[]): Question => ({ ...base, id, type: 'fill', prompt, accepted })

describe('isDuplicate', () => {
  it('finds the same prompt, whatever its case, umlauts and end punctuation', () => {
    expect(isDuplicate(tf('a', 'Der Rhein mündet in die Nordsee.'), tf('b', 'der rhein muendet in die nordsee'))).toBe(true)
  })

  it('finds a question asked again in slightly other words', () => {
    const budapest = mc('a', 'Welcher Fluss fließt durch Budapest?', ['Rhein', 'Donau', 'Elbe'], 1)
    expect(isDuplicate(budapest, mc('b', 'Welcher Fluss fließt durch die Stadt Budapest?', ['Donau', 'Oder', 'Main'], 0))).toBe(true)
    expect(isDuplicate(budapest, mc('c', 'Durch Budapest fließt welcher Fluss?', ['Po', 'Donau'], 1))).toBe(true)
  })

  it('finds a statement turned round as the same question', () => {
    expect(isDuplicate(tf('a', 'Der Rhein mündet in die Nordsee.'), tf('b', 'Der Rhein mündet nicht in die Nordsee.', false))).toBe(true)
  })

  it('finds the same answer asked with fewer shared words', () => {
    const a = fill('a', 'Der längste Fluss Europas heißt ____.', ['Wolga'])
    const b = fill('b', 'Der längste Fluss in ganz Europa ist die ____.', ['Wolga'])
    expect(isDuplicate(a, b)).toBe(true)
    expect(isDuplicate(a, fill('c', 'Der längste Fluss in ganz Europa ist die ____.', ['Donau']))).toBe(false)
  })

  it('finds matching and ordering over the same items, in any order', () => {
    const pairs = [
      { left: 'Seine', right: 'Paris' },
      { left: 'Themse', right: 'London' },
    ]
    const a: Question = { ...base, id: 'a', type: 'match', prompt: 'Ordne die Flüsse den Städten zu.', pairs }
    const b: Question = { ...base, id: 'b', type: 'match', prompt: 'Welche Stadt liegt an welchem Fluss?', pairs: [...pairs].reverse() }
    expect(isDuplicate(a, b)).toBe(true)
  })

  it('keeps questions about other things, and ones with other numbers', () => {
    expect(isDuplicate(tf('a', 'Der Rhein mündet in die Nordsee.'), tf('b', 'Die Elbe mündet in die Nordsee.'))).toBe(false)
    expect(isDuplicate(mc('a', 'Wie viel ist 3 + 4?', ['6', '7'], 1), mc('b', 'Wie viel ist 3 + 5?', ['8', '9'], 0))).toBe(false)
    expect(isDuplicate(tf('a', 'Kolumbus erreichte 1492 Amerika.'), tf('b', 'Kolumbus erreichte 1493 Amerika.'))).toBe(false)
    expect(
      isDuplicate(
        mc('a', 'Welcher Fluss fließt durch Budapest?', ['Rhein', 'Donau'], 1),
        mc('b', 'Durch welche Hauptstadt fließt die Donau außerdem?', ['Wien', 'Bern'], 0),
      ),
    ).toBe(false)
  })
})

describe('dropDuplicates', () => {
  it('drops what repeats the bank or a question kept before it, and says what it repeats', () => {
    const bank = [tf('old', 'Der Rhein mündet in die Nordsee.')]
    const made = [
      tf('n1', 'Die Elbe fließt durch Hamburg.'),
      tf('n2', 'Der Rhein mündet in die Nordsee!'),
      tf('n3', 'Die Elbe fließt durch Hamburg'),
      tf('n4', 'Die Donau fließt ins Schwarze Meer.'),
    ]
    const { kept, dropped } = dropDuplicates(made, bank)
    expect(kept.map((q) => q.id)).toEqual(['n1', 'n4'])
    expect(dropped.map((d) => [d.question.id, d.repeats.id])).toEqual([
      ['n2', 'old'],
      ['n3', 'n1'],
    ])
  })
})
