import { describe, expect, it } from 'vitest'
import { FakeGenerator } from './FakeGenerator'

const request = { topicTitle: 'Vulkane', uploadId: 'u1', material: [], count: 7 }

describe('FakeGenerator', () => {
  it('makes the requested number of German questions of every type', async () => {
    const questions = await new FakeGenerator().generate(request)
    expect(questions).toHaveLength(7)
    expect(new Set(questions.map((q) => q.type))).toEqual(new Set(['mc', 'tf', 'fill', 'match', 'order']))
    for (const q of questions) {
      expect(q.prompt).toContain('Vulkane')
      expect(q.upload).toBe('u1')
      expect(q.explanation).not.toBe('')
    }
  })

  it('gives every question a unique id', async () => {
    const questions = await new FakeGenerator().generate({ ...request, count: 20 })
    expect(new Set(questions.map((q) => q.id)).size).toBe(20)
  })

  it('does not repeat existing prompts on a top-up', async () => {
    const generator = new FakeGenerator()
    const first = await generator.generate(request)
    const second = await generator.generate({ ...request, uploadId: 'u2', existing: first })
    const prompts = new Set(first.map((q) => q.prompt))
    expect(second.some((q) => prompts.has(q.prompt))).toBe(false)
  })
})
