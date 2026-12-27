import { describe, expect, it } from 'vitest'
import { isCorrect, normalizeText, sameText } from './grade'
import type { Question } from './model'

const base = { id: 'q', prompt: 'Frage', difficulty: 1, explanation: '', createdAt: '2026-12-20T00:00:00Z' } as const

const mc: Question = { ...base, type: 'mc', choices: ['Rhein', 'Donau', 'Elbe'], answer: 1 }
const tf: Question = { ...base, type: 'tf', answer: false }
const fill: Question = { ...base, type: 'fill', accepted: ['Großglockner', 'der Großglockner'] }
const match: Question = {
  ...base,
  type: 'match',
  pairs: [
    { left: 'Seine', right: 'Paris' },
    { left: 'Themse', right: 'London' },
    { left: 'Moldau', right: 'Prag' },
  ],
}
const order: Question = { ...base, type: 'order', items: ['Wolga', 'Donau', 'Rhein'] }

describe('normalizeText', () => {
  it.each([
    ['Donau', 'donau'],
    ['  Donau  ', 'donau'],
    ['Donau.', 'donau'],
    ['Donau!?', 'donau'],
    ['„Donau“', 'donau'],
    ['"Donau",', 'donau'],
    ['Schwarzes   Meer', 'schwarzes meer'],
    ['Grün', 'gruen'],
    ['ÖSTERREICH', 'oesterreich'],
    ['Straße', 'strasse'],
    ['Müller-Lüdenscheidt', 'mueller-luedenscheidt'],
  ])('%j → %j', (input, expected) => {
    expect(normalizeText(input)).toBe(expected)
  })

  it('treats a decomposed umlaut like a composed one', () => {
    expect(normalizeText('Grün')).toBe('gruen')
  })

  it('keeps a leading minus and punctuation inside the answer', () => {
    expect(normalizeText('-5')).toBe('-5')
    expect(normalizeText('1/2')).toBe('1/2')
    expect(normalizeText('3,5')).toBe('3,5')
  })
})

describe('sameText', () => {
  it('accepts umlauts written out, in either direction', () => {
    expect(sameText('Grossglockner', 'Großglockner')).toBe(true)
    expect(sameText('Muenchen', 'München')).toBe(true)
    expect(sameText('Köln', 'Koeln')).toBe(true)
  })

  it('does not accept a different word', () => {
    expect(sameText('Donau', 'Don')).toBe(false)
    expect(sameText('Rhein', 'Rhone')).toBe(false)
  })
})

describe('isCorrect', () => {
  it('grades multiple choice by index', () => {
    expect(isCorrect(mc, 1)).toBe(true)
    expect(isCorrect(mc, 0)).toBe(false)
    expect(isCorrect(mc, 'Donau')).toBe(false)
  })

  it('grades true/false', () => {
    expect(isCorrect(tf, false)).toBe(true)
    expect(isCorrect(tf, true)).toBe(false)
    expect(isCorrect(tf, 0)).toBe(false)
  })

  it('grades fill-in leniently against every accepted answer', () => {
    expect(isCorrect(fill, 'Großglockner')).toBe(true)
    expect(isCorrect(fill, 'grossglockner.')).toBe(true)
    expect(isCorrect(fill, '  Der   Grossglockner ')).toBe(true)
    expect(isCorrect(fill, 'Zugspitze')).toBe(false)
    expect(isCorrect(fill, '')).toBe(false)
    expect(isCorrect(fill, '   ')).toBe(false)
  })

  it('grades matching: every left must get its own right', () => {
    expect(isCorrect(match, ['Paris', 'London', 'Prag'])).toBe(true)
    expect(isCorrect(match, ['London', 'Paris', 'Prag'])).toBe(false)
    expect(isCorrect(match, ['Paris', 'London'])).toBe(false)
    expect(isCorrect(match, 'Paris')).toBe(false)
  })

  it('grades ordering: the exact order only', () => {
    expect(isCorrect(order, ['Wolga', 'Donau', 'Rhein'])).toBe(true)
    expect(isCorrect(order, ['Donau', 'Wolga', 'Rhein'])).toBe(false)
    expect(isCorrect(order, ['Wolga', 'Donau'])).toBe(false)
    expect(isCorrect(order, ['Wolga', 'Donau', 'Rhein', 'Elbe'])).toBe(false)
  })
})
