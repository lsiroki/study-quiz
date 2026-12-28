import { describe, expect, it } from 'vitest'
import { validateQuestions } from '../quiz/validate'
import { buildPrompt, fileLabels, toQuestionInputs } from './prompt'

describe('buildPrompt', () => {
  it('asks in German for the count, the ages and only what the material says', () => {
    const prompt = buildPrompt({ topicTitle: 'Vulkane', count: 30, labels: ['Seite 1', 'Seite 2'], existing: [] })
    expect(prompt).toContain('„Vulkane“')
    expect(prompt).toContain('genau 30 Fragen auf Deutsch')
    expect(prompt).toContain('zwischen 10 und 13 Jahren')
    expect(prompt).toContain('ausschließlich der beigefügte Lernstoff: 2 Fotos von Seiten')
    expect(prompt).not.toContain('gibt es schon')
  })

  it('lists the questions there are already and says which part this is', () => {
    const prompt = buildPrompt({
      topicTitle: 'Vulkane',
      count: 15,
      labels: ['PDF 1'],
      existing: [{ prompt: 'Was ist Magma?' }],
      part: { part: 2, parts: 2 },
    })
    expect(prompt).toContain('eine PDF')
    expect(prompt).toContain('dies ist Teil 2')
    expect(prompt).toContain('- Was ist Magma?')
  })

  it('lists the questions the parent flagged as wrong on their own, as mistakes not to repeat', () => {
    const prompt = buildPrompt({
      topicTitle: 'Vulkane',
      count: 30,
      labels: ['Seite 1'],
      existing: [{ prompt: 'Was ist Magma?' }, { prompt: 'Vulkane sind kalt.', flagged: '2026-12-28T09:00:00Z' }],
      topUp: true,
    })
    const [known, flagged] = prompt.split('als fehlerhaft markiert')
    expect(known).toContain('- Was ist Magma?')
    expect(known).not.toContain('Vulkane sind kalt.')
    expect(flagged).toContain('- Vulkane sind kalt.')
    expect(buildPrompt({ topicTitle: 'Vulkane', count: 30, labels: ['Seite 1'], existing: [] })).not.toContain(
      'fehlerhaft',
    )
  })

  it('asks a top-up for what the existing questions leave out, or for it another way', () => {
    const prompt = buildPrompt({
      topicTitle: 'Vulkane',
      count: 30,
      labels: ['Seite 1'],
      existing: [{ prompt: 'Was ist Magma?' }],
      topUp: true,
    })
    expect(prompt).toContain('Das Kind kennt diese Fragen schon gut')
    expect(prompt).toContain('was diese Fragen auslassen')
    expect(prompt).toContain('- Was ist Magma?')
  })
})

describe('fileLabels', () => {
  it('counts photos as pages and PDFs on their own', () => {
    const files = [{ mimeType: 'image/jpeg' }, { mimeType: 'application/pdf' }, { mimeType: 'image/jpeg' }]
    expect(fileLabels(files)).toEqual(['Seite 1', 'PDF 1', 'Seite 2'])
  })
})

describe('toQuestionInputs', () => {
  it('turns Gemini’s flat answer into valid questions of every type', () => {
    const answer = {
      questions: [
        { type: 'mc', prompt: 'Was ist heiß?', choices: ['Lava', 'Eis'], answerIndex: 0, difficulty: 1, explanation: 'Lava ist heiß.', source: 'Seite 1', answerBool: true },
        { type: 'tf', prompt: 'Vulkane sind kalt.', answerBool: false, difficulty: 1, explanation: 'Sie sind heiß.', source: 'Seite 1' },
        { type: 'fill', prompt: 'Flüssiges Gestein heißt ____.', accepted: ['Magma'], difficulty: 2, explanation: 'Magma.', source: 'Seite 2' },
        { type: 'match', prompt: 'Ordne zu.', pairs: [{ left: 'Ätna', right: 'Italien' }, { left: 'Fuji', right: 'Japan' }], difficulty: 2, explanation: 'So.', source: 'Seite 2' },
        { type: 'order', prompt: 'Ordne.', items: ['Magma', 'Lava'], difficulty: 3, explanation: 'Erst Magma.', source: 'Seite 2' },
        { type: 'mc', prompt: 'Kaputt', choices: ['A'], answerIndex: 3, difficulty: 1, explanation: '', source: '' },
      ],
    }
    let n = 0
    const inputs = toQuestionInputs(answer, () => `q-u1-${++n}`, 'u1', '2026-12-27T10:00:00.000Z')
    const { questions, dropped } = validateQuestions(inputs)
    expect(questions.map((q) => q.type)).toEqual(['mc', 'tf', 'fill', 'match', 'order'])
    expect(dropped).toEqual([{ index: 5, id: 'q-u1-6', reason: 'bad-choices' }])
    expect(questions[0]).toMatchObject({ id: 'q-u1-1', answer: 0, upload: 'u1', source: 'Seite 1' })
    expect(questions[0]).not.toHaveProperty('answerBool')
    expect(questions[1]).toMatchObject({ answer: false })
  })

  it('finds nothing in an answer without a list', () => {
    expect(toQuestionInputs(undefined, () => 'x', 'u1', '')).toEqual([])
    expect(toQuestionInputs({ questions: 'no' }, () => 'x', 'u1', '')).toEqual([])
  })
})
