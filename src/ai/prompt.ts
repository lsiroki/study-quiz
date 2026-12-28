import type { Question } from '../quiz/model'

/**
 * What Gemini is asked (in German, D-27): the prompt for children aged 10–13, the JSON schema of
 * its answer, and turning its answer into questions for `validateQuestions`.
 */
export interface PromptInput {
  topicTitle: string
  count: number
  /** How each file of the request is labelled before it ("Seite 3", "PDF 1"). */
  labels: string[]
  /**
   * Questions the topic already has (and earlier parts of this upload made): not to be repeated.
   * Those the parent flagged as wrong (D-29) are listed on their own, as mistakes to avoid.
   */
  existing: Pick<Question, 'prompt' | 'flagged'>[]
  /** Set when the upload is sent in parts. */
  part?: { part: number; parts: number }
  /** A top-up: new questions on material the existing ones already ask about (W9). */
  topUp?: boolean
}

/** The most existing prompts listed in the request, the newest ones. */
const MAX_EXISTING = 120

/** The most flagged prompts listed in the request, the newest ones. */
const MAX_FLAGGED = 40

export function buildPrompt(input: PromptInput): string {
  const { topicTitle, count, labels, existing, part, topUp } = input
  const lines = [
    `Du schreibst Quizfragen für ein Kind zwischen 10 und 13 Jahren. Das Thema heißt „${topicTitle}“.`,
    `Grundlage ist ausschließlich der beigefügte Lernstoff: ${describe(labels)}. Lies ihn genau, auch Bildunterschriften, Tabellen und Merkkästen.`,
    ...(part
      ? [`Der Lernstoff kommt in ${part.parts} Teilen; dies ist Teil ${part.part}. Schreib Fragen nur zu diesem Teil.`]
      : []),
    '',
    `Schreib genau ${count} Fragen auf Deutsch. Regeln:`,
    '- Frag nur, was im Lernstoff steht. Kein Wissen von außerhalb, keine Fragen zum Buch, zu Seitenzahlen oder zum Aussehen der Seiten.',
    '- Einfache, klare Sätze, wie in einem Schulbuch der 5. bis 7. Klasse. Keine Fangfragen, keine doppelten Verneinungen.',
    '- Decke den ganzen Lernstoff ab, die wichtigsten Begriffe, Fakten und Zusammenhänge zuerst.',
    '- Jede Frage steht für sich und verrät nicht die Antwort auf eine andere.',
    '- Mische die Typen: etwa 40 % "mc", 20 % "tf", 20 % "fill", 10 % "match" und 10 % "order". Lässt der Lernstoff für "match" oder "order" nichts Sinnvolles her, nimm stattdessen "mc".',
    '- "difficulty": 1 = leicht (einen Begriff oder Fakt wiedererkennen), 2 = mittel (verstehen, zuordnen), 3 = schwer (vergleichen, anwenden, Zusammenhänge). Etwa ein Drittel von jeder Stufe.',
    '- "explanation": ein kurzer Satz, der erklärt, warum die richtige Antwort stimmt.',
    `- "source": wo im Lernstoff die Antwort steht, zum Beispiel "${labels[0] ?? 'Seite 1'}" (bei einer PDF mit ihrer Seite, etwa "PDF 1, Seite 3").`,
    '',
    'So sieht jeder Typ aus (Felder, die ein Typ nicht braucht, lässt du weg):',
    '- "mc" (Auswahl): "prompt" ist eine Frage, "choices" sind 3 oder 4 verschiedene, glaubwürdige Antworten, "answerIndex" ist die Stelle der richtigen Antwort (ab 0). Die richtige Antwort steht nicht immer an derselben Stelle.',
    '- "tf" (stimmt/stimmt nicht): "prompt" ist eine Aussage, "answerBool" sagt, ob sie stimmt. Etwa die Hälfte der Aussagen ist falsch.',
    '- "fill" (Lücke): "prompt" ist ein Satz mit "____" an der Stelle eines fehlenden Wortes oder einer Zahl. "accepted" sind die richtigen Antworten, die übliche Schreibweise zuerst, dazu andere richtige Schreibweisen. Die Antwort ist kurz: ein Wort, ein Name oder eine Zahl.',
    '- "match" (zuordnen): "prompt" sagt, was zugeordnet wird, "pairs" sind 3 bis 5 Paare aus "left" und "right". Alle linken und alle rechten Teile sind verschieden.',
    '- "order" (Reihenfolge): "prompt" sagt, wonach geordnet wird (zum Beispiel "zuerst das Älteste"), "items" sind 3 bis 5 verschiedene Teile in der richtigen Reihenfolge.',
  ]
  const known = existing.filter((q) => !q.flagged).slice(-MAX_EXISTING)
  const flagged = existing.filter((q) => q.flagged).slice(-MAX_FLAGGED)
  if (known.length > 0) {
    lines.push(
      '',
      topUp
        ? 'Das Kind kennt diese Fragen schon gut. Stell keine davon noch einmal und keine, die nur anders formuliert ist. Frag stattdessen nach dem, was diese Fragen auslassen, oder frag Bekanntes auf eine neue Art: mit einem anderen Typ, andersherum oder nach einem Zusammenhang statt nach einem einzelnen Fakt:'
        : 'Diese Fragen gibt es schon. Stell keine davon noch einmal und keine, die nur anders formuliert ist:',
      ...known.map((q) => `- ${q.prompt}`),
    )
  }
  if (flagged.length > 0) {
    lines.push(
      '',
      'Diese Fragen hat ein Elternteil als fehlerhaft markiert: falsch, unklar oder nicht aus dem Lernstoff. Stell keine davon noch einmal und mach nicht denselben Fehler:',
      ...flagged.map((q) => `- ${q.prompt}`),
    )
  }
  return lines.join('\n')
}

function describe(labels: string[]): string {
  const pages = labels.filter((l) => l.startsWith('Seite')).length
  const pdfs = labels.length - pages
  const parts = [
    ...(pages > 0 ? [pages === 1 ? 'ein Foto einer Seite' : `${pages} Fotos von Seiten`] : []),
    ...(pdfs > 0 ? [pdfs === 1 ? 'eine PDF' : `${pdfs} PDFs`] : []),
  ]
  return `${parts.join(' und ')}, jeweils mit ihrer Bezeichnung davor`
}

/** The label before each file of an upload: photos count as pages, PDFs are numbered on their own. */
export function fileLabels(files: { mimeType: string }[]): string[] {
  let page = 0
  let pdf = 0
  return files.map((f) => (f.mimeType === PDF ? `PDF ${++pdf}` : `Seite ${++page}`))
}

const PDF = 'application/pdf'

/**
 * The answer's schema (Gemini's OpenAPI subset). Gemini's schemas have no unions, so all types
 * share one object and the type says which fields count; `toQuestionInput` sorts them out.
 */
export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING', enum: ['mc', 'tf', 'fill', 'match', 'order'] },
          prompt: { type: 'STRING' },
          choices: { type: 'ARRAY', items: { type: 'STRING' } },
          answerIndex: { type: 'INTEGER' },
          answerBool: { type: 'BOOLEAN' },
          accepted: { type: 'ARRAY', items: { type: 'STRING' } },
          pairs: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: { left: { type: 'STRING' }, right: { type: 'STRING' } },
              required: ['left', 'right'],
            },
          },
          items: { type: 'ARRAY', items: { type: 'STRING' } },
          difficulty: { type: 'INTEGER' },
          explanation: { type: 'STRING' },
          source: { type: 'STRING' },
        },
        required: ['type', 'prompt', 'difficulty', 'explanation', 'source'],
        propertyOrdering: [
          'type',
          'prompt',
          'choices',
          'answerIndex',
          'answerBool',
          'accepted',
          'pairs',
          'items',
          'difficulty',
          'explanation',
          'source',
        ],
      },
    },
  },
  required: ['questions'],
} as const

/**
 * The raw questions of Gemini's answer, shaped like the question model, with ids and the upload
 * set, ready for `validateQuestions` (which drops whatever is broken). Not a list: none.
 */
export function toQuestionInputs(answer: unknown, ids: () => string, upload: string, createdAt: string): unknown[] {
  const list = (answer as { questions?: unknown } | null)?.questions
  if (!Array.isArray(list)) return []
  return list.map((raw: unknown) => {
    if (typeof raw !== 'object' || raw === null) return raw
    const r = raw as Record<string, unknown>
    const answerValue = r.type === 'mc' ? r.answerIndex : r.type === 'tf' ? r.answerBool : undefined
    return {
      id: ids(),
      type: r.type,
      prompt: r.prompt,
      difficulty: r.difficulty,
      explanation: r.explanation,
      source: r.source,
      upload,
      createdAt,
      ...(r.type === 'mc' ? { choices: r.choices } : {}),
      ...(answerValue !== undefined ? { answer: answerValue } : {}),
      ...(r.type === 'fill' ? { accepted: r.accepted } : {}),
      ...(r.type === 'match' ? { pairs: r.pairs } : {}),
      ...(r.type === 'order' ? { items: r.items } : {}),
    }
  })
}
