/**
 * Every string the user sees, in German. Components import from here and never inline text.
 * Functions are used where a string needs values filled in.
 */
export const de = {
  app: {
    name: 'Lernquiz',
    shortName: 'Lernquiz',
    description: 'Lernen mit Quiz, Sternen und Abzeichen – aus deinem eigenen Lernstoff.',
    demoBadge: 'Demo',
    demoBadgeTitle: 'Demo-Modus: Beispieldaten, nichts wird in Google Drive gespeichert.',
  },
  status: {
    loading: 'Einen Moment …',
    offline: 'Offline – die App funktioniert trotzdem.',
    loadFailed: 'Das hat leider nicht geklappt. Bitte lade die Seite neu.',
    updateReady: 'Eine neue Version ist da.',
    updateNow: 'Jetzt aktualisieren',
  },
  home: {
    greeting: 'Hallo!',
    intro: 'Hier lernst du mit kurzen Quizzen aus deinem eigenen Lernstoff.',
    todayLabel: 'Heute',
    noTopic: 'Noch kein Thema. Lade zuerst Lernstoff hoch.',
    questionCount: (count: number) => (count === 1 ? '1 Frage' : `${count} Fragen`),
    startQuiz: 'Quiz starten (10 Fragen)',
    comingSoon: 'Kommt bald',
    moreTopics: (count: number) =>
      count === 1 ? '1 weiteres Thema' : `${count} weitere Themen`,
    childrenLabel: 'Wer lernt heute?',
  },
} as const

export type Strings = typeof de
