import type { Question } from '../quiz/model'
import { addDays, toDay, type Day } from '../quiz/day'
import { SCHEMA_VERSION, paths, type AppFile, type QuestionsFile, type RewardsFile, type TopicFile } from '../storage/files'
import { playSampleWeek } from './sampleHistory'
import type { MaterialInput, Store } from '../storage/Store'

/**
 * Sample data for demo mode, development and tests: two children and three topics with German
 * questions of every type. The newest topic ("Flüsse Europas") is "Heute".
 */
export const sampleApp: AppFile = {
  version: SCHEMA_VERSION,
  children: [
    { id: 'mia', name: 'Mia', avatar: '🦊', email: 'mia@example.com' },
    { id: 'ben', name: 'Ben', avatar: '🐢', email: 'ben@example.com' },
  ],
}

export const sampleParent = { email: 'eltern@example.com', name: 'Eltern' }

export interface SampleTopic {
  id: string
  topic: TopicFile
  questions: Question[]
}

const at = (date: string) => `${date}T16:00:00.000Z`

export const sampleTopics: SampleTopic[] = [
  {
    id: 'Flüsse Europas',
    topic: { version: SCHEMA_VERSION, title: 'Flüsse Europas', createdAt: at('2026-12-20') },
    questions: [
      {
        id: 'q-fluesse-1', type: 'mc', difficulty: 1, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Welcher Fluss fließt durch Budapest?',
        choices: ['Rhein', 'Donau', 'Elbe', 'Weichsel'], answer: 1,
        explanation: 'Die Donau teilt Budapest in Buda und Pest.', source: 'Seite 2',
      },
      {
        id: 'q-fluesse-2', type: 'tf', difficulty: 1, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Der Rhein mündet in die Nordsee.', answer: true,
        explanation: 'Der Rhein mündet in den Niederlanden in die Nordsee.', source: 'Seite 1',
      },
      {
        id: 'q-fluesse-3', type: 'fill', difficulty: 2, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Der längste Fluss Europas heißt ____.', accepted: ['Wolga'],
        explanation: 'Die Wolga ist mit etwa 3500 km der längste Fluss Europas.', source: 'Seite 3',
      },
      {
        id: 'q-fluesse-4', type: 'match', difficulty: 2, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Ordne jeden Fluss einer Stadt zu, durch die er fließt.',
        pairs: [
          { left: 'Seine', right: 'Paris' },
          { left: 'Themse', right: 'London' },
          { left: 'Moldau', right: 'Prag' },
        ],
        explanation: 'Paris liegt an der Seine, London an der Themse, Prag an der Moldau.', source: 'Seite 2',
      },
      {
        id: 'q-fluesse-5', type: 'order', difficulty: 3, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Ordne die Flüsse nach ihrer Länge, den längsten zuerst.',
        items: ['Wolga', 'Donau', 'Rhein', 'Elbe'],
        explanation: 'Wolga (ca. 3500 km), Donau (ca. 2850 km), Rhein (ca. 1230 km), Elbe (ca. 1090 km).', source: 'Seite 3',
      },
      {
        id: 'q-fluesse-6', type: 'mc', difficulty: 2, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'In welches Meer mündet die Donau?',
        choices: ['Ostsee', 'Mittelmeer', 'Schwarzes Meer', 'Nordsee'], answer: 2,
        explanation: 'Die Donau mündet in Rumänien in das Schwarze Meer.', source: 'Seite 2',
      },
      {
        id: 'q-fluesse-7', type: 'tf', difficulty: 2, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Die Elbe fließt durch Hamburg.', answer: true,
        explanation: 'Hamburg liegt an der Elbe, kurz bevor sie in die Nordsee mündet.', source: 'Seite 1',
      },
      {
        id: 'q-fluesse-8', type: 'fill', difficulty: 1, createdAt: at('2026-12-20'), upload: 'u-fluesse-1',
        prompt: 'Ein Fluss beginnt an seiner ____ und endet an seiner Mündung.',
        accepted: ['Quelle'],
        explanation: 'Der Anfang eines Flusses heißt Quelle.', source: 'Seite 1',
      },
    ],
  },
  {
    id: 'Bruchrechnen',
    topic: { version: SCHEMA_VERSION, title: 'Bruchrechnen', createdAt: at('2026-12-10') },
    questions: [
      {
        id: 'q-brueche-1', type: 'mc', difficulty: 1, createdAt: at('2026-12-10'), upload: 'u-brueche-1',
        prompt: 'Wie viel ist 1/2 + 1/4?', choices: ['2/6', '3/4', '1/8', '2/4'], answer: 1,
        explanation: '1/2 sind 2/4, und 2/4 + 1/4 = 3/4.', source: 'Seite 5',
      },
      {
        id: 'q-brueche-2', type: 'tf', difficulty: 1, createdAt: at('2026-12-10'), upload: 'u-brueche-1',
        prompt: '2/4 und 1/2 sind gleich groß.', answer: true,
        explanation: 'Kürzt man 2/4 mit 2, erhält man 1/2.', source: 'Seite 4',
      },
      {
        id: 'q-brueche-3', type: 'fill', difficulty: 2, createdAt: at('2026-12-10'), upload: 'u-brueche-1',
        prompt: 'Die Zahl unter dem Bruchstrich heißt ____.', accepted: ['Nenner'],
        explanation: 'Oben steht der Zähler, unten der Nenner.', source: 'Seite 4',
      },
      {
        id: 'q-brueche-4', type: 'order', difficulty: 2, createdAt: at('2026-12-10'), upload: 'u-brueche-1',
        prompt: 'Ordne die Brüche der Größe nach, den kleinsten zuerst.',
        items: ['1/8', '1/4', '1/2', '3/4'],
        explanation: '1/8 < 1/4 < 1/2 < 3/4.', source: 'Seite 6',
      },
      {
        id: 'q-brueche-5', type: 'match', difficulty: 3, createdAt: at('2026-12-10'), upload: 'u-brueche-1',
        prompt: 'Ordne jedem Bruch die passende Dezimalzahl zu.',
        pairs: [
          { left: '1/2', right: '0,5' },
          { left: '1/4', right: '0,25' },
          { left: '3/4', right: '0,75' },
        ],
        explanation: 'Man teilt den Zähler durch den Nenner: 1 : 4 = 0,25.', source: 'Seite 7',
      },
      {
        id: 'q-brueche-6', type: 'mc', difficulty: 3, createdAt: at('2026-12-10'), upload: 'u-brueche-1',
        prompt: 'Wie viel ist 2/3 von 12?', choices: ['6', '8', '9', '4'], answer: 1,
        explanation: '12 : 3 = 4, und 4 · 2 = 8.', source: 'Seite 8',
      },
    ],
  },
  {
    id: 'Die Römer',
    topic: { version: SCHEMA_VERSION, title: 'Die Römer', createdAt: at('2026-11-28') },
    questions: [
      {
        id: 'q-roemer-1', type: 'mc', difficulty: 1, createdAt: at('2026-11-28'), upload: 'u-roemer-1',
        prompt: 'Wie hieß der Herrscher des Römischen Reiches?',
        choices: ['König', 'Kaiser', 'Pharao', 'Zar'], answer: 1,
        explanation: 'Seit Augustus herrschten im Römischen Reich Kaiser.', source: 'Seite 12',
      },
      {
        id: 'q-roemer-2', type: 'tf', difficulty: 1, createdAt: at('2026-11-28'), upload: 'u-roemer-1',
        prompt: 'Die Römer bauten Wasserleitungen, die Aquädukte heißen.', answer: true,
        explanation: 'Aquädukte brachten frisches Wasser über weite Strecken in die Städte.', source: 'Seite 14',
      },
      {
        id: 'q-roemer-3', type: 'fill', difficulty: 2, createdAt: at('2026-11-28'), upload: 'u-roemer-1',
        prompt: 'Die Grenze des Römischen Reiches in Germanien hieß ____.',
        accepted: ['Limes', 'der Limes'],
        explanation: 'Der Limes war ein Grenzwall mit Wachtürmen.', source: 'Seite 15',
      },
      {
        id: 'q-roemer-4', type: 'match', difficulty: 2, createdAt: at('2026-11-28'), upload: 'u-roemer-1',
        prompt: 'Ordne die römischen Zahlen ihrem Wert zu.',
        pairs: [
          { left: 'V', right: '5' },
          { left: 'X', right: '10' },
          { left: 'L', right: '50' },
        ],
        explanation: 'V steht für 5, X für 10 und L für 50.', source: 'Seite 13',
      },
      {
        id: 'q-roemer-5', type: 'tf', difficulty: 3, createdAt: at('2026-11-28'), upload: 'u-roemer-1',
        prompt: 'Köln wurde von den Römern gegründet.', answer: true,
        explanation: 'Köln hieß bei den Römern Colonia Claudia Ara Agrippinensium.', source: 'Seite 16',
      },
      {
        id: 'q-roemer-6', type: 'order', difficulty: 3, createdAt: at('2026-11-28'), upload: 'u-roemer-1',
        prompt: 'Bringe die Ereignisse in die richtige zeitliche Reihenfolge.',
        items: ['Gründung Roms', 'Caesar wird ermordet', 'Augustus wird Kaiser', 'Untergang Westroms'],
        explanation: '753 v. Chr., 44 v. Chr., 27 v. Chr., 476 n. Chr.', source: 'Seite 12',
      },
    ],
  },
]

/**
 * Ben's past week (D-22): "Die Römer" from six days ago until it was mastered, then two days of
 * "Bruchrechnen", which is due again today. He comes in with a six-day streak, a few badges and his goal
 * nearly reached, so one good quiz today brings the seven-day streak and the celebration. Mia
 * starts fresh, with a goal of 150 stars.
 */
export function sampleWeek(today: Day) {
  const banks = sampleTopics.map(({ id, topic, questions }) => ({ id, title: topic.title, questions }))
  return playSampleWeek(
    banks,
    [
      { daysAgo: 6, topicId: 'Die Römer', rounds: 3 },
      { daysAgo: 5, topicId: 'Die Römer', rounds: 3 },
      { daysAgo: 4, topicId: 'Die Römer', rounds: 3 },
      { daysAgo: 3, topicId: 'Die Römer', rounds: 3 },
      { daysAgo: 2, topicId: 'Bruchrechnen', rounds: 3 },
      { daysAgo: 1, topicId: 'Bruchrechnen', rounds: 3 },
    ],
    {
      today,
      wrong: new Set(['q-roemer-3', 'q-roemer-6', 'q-roemer-5@5', 'q-brueche-4', 'q-brueche-5', 'q-brueche-6@1']),
      goal: { title: SAMPLE_GOAL_BEN, stars: SAMPLE_GOAL_BEN_STARS },
    },
  )
}

export const SAMPLE_GOAL_BEN = 'Kinoabend'
export const SAMPLE_GOAL_BEN_STARS = 25
export const SAMPLE_GOAL_MIA = 'Eis'
export const SAMPLE_GOAL_MIA_STARS = 150

/**
 * A stand-in for a sample topic's material: a page with its title, so a top-up ("Neue Fragen
 * erzeugen") has something to start from. Only `FakeGenerator` ever gets it, never Gemini.
 */
export function sampleMaterial(title: string): MaterialInput {
  const text = title.replace(/[<&>]/g, '')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="594">` +
    `<rect width="100%" height="100%" fill="#fff"/><text x="30" y="60" font-size="28">${text}</text></svg>`
  return { name: '01-seite.svg', mimeType: 'image/svg+xml', data: new Blob([svg], { type: 'image/svg+xml' }) }
}

/** The upload a sample topic's questions and its stand-in material belong to. */
export const sampleUploadId = (topic: SampleTopic) => topic.questions[0]?.upload ?? 'u-sample'

/** Writes the sample data into a store (normally a fresh `MemoryStore`), Ben's week up to `now`. */
export async function seedSampleData(store: Store, now: Date = new Date()): Promise<void> {
  await store.writeJson(paths.app, sampleApp)
  for (const sample of sampleTopics) {
    const { id, topic, questions } = sample
    await store.writeJson(paths.topic(id), topic)
    const file: QuestionsFile = { version: SCHEMA_VERSION, questions }
    await store.writeJson(paths.questions(id), file)
    await store.uploadMaterial(id, sampleUploadId(sample), [sampleMaterial(topic.title)])
  }
  const ben = sampleWeek(toDay(now))
  for (const [topicId, file] of ben.progress) {
    if (file.history.length > 0) await store.writeJson(paths.progress(topicId, 'ben'), file)
  }
  await store.writeJson(paths.rewards('ben'), ben.rewards)
  const mia: RewardsFile = {
    version: SCHEMA_VERSION,
    badges: [],
    goal: { title: SAMPLE_GOAL_MIA, stars: SAMPLE_GOAL_MIA_STARS, setAt: addDays(toDay(now), -1) + 'T00:00:00.000Z' },
  }
  await store.writeJson(paths.rewards('mia'), mia)
}
