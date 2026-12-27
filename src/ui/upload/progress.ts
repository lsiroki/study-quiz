import type { UploadFailure, UploadStep } from '../../upload/upload'
import { de } from '../i18n/de'

const t = de.upload

/** Who uses the upload: the child gets told to ask a parent where the parent area is needed. */
export type Audience = 'child' | 'parent'

export function errorMessage(code: UploadFailure['code'], audience: Audience): string {
  const message = t.error[code]
  return typeof message === 'string' ? message : message[audience]
}

/** Where the bar stands for a step, from 0 to 100; generating creeps on while Gemini works. */
export function progressOf(step: UploadStep | undefined, elapsedMs: number): number {
  if (!step) return 3
  switch (step.step) {
    case 'saving':
      return 3 + (17 * step.done) / Math.max(1, step.total)
    case 'reading':
      return 15
    case 'generating': {
      const width = 75 / step.parts
      const creep = step.waitSeconds ? 0 : 1 - Math.exp(-elapsedMs / 25_000)
      return 20 + width * (step.part - 1) + width * 0.95 * creep
    }
    case 'storing':
      return 97
  }
}

export function stepText(step: UploadStep | undefined): string {
  if (!step) return t.step.reading
  switch (step.step) {
    case 'saving':
      return t.step.saving(step.done, step.total)
    case 'reading':
      return t.step.reading
    case 'generating':
      if (step.waitSeconds) return t.step.waiting(step.waitSeconds)
      return step.parts > 1 ? t.step.generatingPart(step.part, step.parts) : t.step.generating
    case 'storing':
      return t.step.storing
  }
}
