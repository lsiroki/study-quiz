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
  profiles: {
    title: 'Wer lernt heute?',
    intro: 'Tippe auf deinen Namen.',
    none: 'Noch keine Kinder angelegt. Das geht im Elternbereich.',
  },
  home: {
    greeting: (name: string) => `Hallo ${name}!`,
    intro: 'Hier lernst du mit kurzen Quizzen aus deinem eigenen Lernstoff.',
    switchChild: 'Wechseln',
    switchChildTitle: 'Anderes Kind auswählen',
    todayLabel: 'Heute',
    noTopic: 'Noch kein Thema. Lade zuerst Lernstoff hoch.',
    questionCount: (count: number) => (count === 1 ? '1 Frage' : `${count} Fragen`),
    round: (round: number, of: number) => `Runde ${round} von ${of}`,
    startQuiz: (count: number) => `Quiz starten (${count === 1 ? '1 Frage' : `${count} Fragen`})`,
    doneToday: 'Für heute geschafft!',
    doneTodayHint: 'Morgen geht es weiter.',
    mixedTitle: 'Gemischte Wiederholung',
    mixedIntro: 'Fragen aus allen Themen, die wieder dran sind.',
    mixedStart: (count: number) => `Wiederholen (${count === 1 ? '1 Frage' : `${count} Fragen`})`,
    mixedNone: 'Gerade ist nichts zu wiederholen.',
    topicsTitle: 'Weitere Themen',
    practise: 'Üben',
    practiseTitle: (topic: string) => `${topic} üben`,
  },
  mastery: {
    label: (topic: string) => `Gelernt in ${topic}`,
    percent: (percent: number) => `${percent} % gelernt`,
  },
  quiz: {
    close: 'Beenden',
    closeTitle: 'Quiz beenden – deine Antworten sind gespeichert',
    progress: (index: number, total: number) => `Frage ${index} von ${total}`,
    mixedTitle: 'Gemischte Wiederholung',
    typeHint: {
      mc: 'Tippe auf die richtige Antwort.',
      tf: 'Stimmt das?',
      fill: 'Schreib das fehlende Wort.',
      match: 'Ziehe jede Antwort an ihren Platz – oder tippe erst auf den Platz, dann auf die Antwort.',
      order: 'Ziehe die Teile in die richtige Reihenfolge – oder tippe sie der Reihe nach an.',
    },
    statementTrue: 'Stimmt',
    statementFalse: 'Stimmt nicht',
    fillLabel: 'Deine Antwort',
    fillPlaceholder: 'Antwort eingeben',
    check: 'Prüfen',
    pool: 'Antworten zum Einsetzen',
    poolEmpty: 'Alles eingesetzt. Tippe auf einen Platz, um ihn wieder frei zu machen.',
    slot: (label: string) => `Platz für ${label}`,
    position: (position: number) => `Platz ${position}`,
    emptySlot: 'frei',
    right: 'Richtig!',
    wrong: 'Leider falsch.',
    yourAnswer: 'Deine Antwort:',
    correctAnswer: 'Richtig ist:',
    statementIsTrue: 'Die Aussage stimmt.',
    statementIsFalse: 'Die Aussage stimmt nicht.',
    next: 'Weiter',
    toResult: 'Zum Ergebnis',
    saveFailed: 'Dein Fortschritt konnte gerade nicht gespeichert werden.',
  },
  result: {
    roundDone: (round: number) => `Runde ${round} geschafft!`,
    mixedDone: 'Wiederholung geschafft!',
    score: (correct: number, asked: number) => `${correct} von ${asked} richtig`,
    praise: (ratio: number) =>
      ratio >= 0.9
        ? 'Super gemacht!'
        : ratio >= 0.7
          ? 'Gut gemacht!'
          : ratio >= 0.5
            ? 'Schon ordentlich – weiter so!'
            : 'Übung macht den Meister!',
    missedTitle: 'Diese Fragen kommen bald noch einmal:',
    nextRound: (round: number, of: number, count: number) =>
      `Weiter mit Runde ${round} von ${of} (${count === 1 ? '1 Frage' : `${count} Fragen`})`,
    doneToday: 'Für heute hast du dieses Thema geschafft. Morgen geht es weiter!',
    home: 'Zur Startseite',
  },
  rewards: {
    starsLabel: (count: number) => (count === 1 ? '1 Stern gesammelt' : `${count} Sterne gesammelt`),
    streakLabel: (days: number) => (days === 1 ? '1 Tag in Folge gelernt' : `${days} Tage in Folge gelernt`),
    quizStars: (stars: number, of: number) => `${stars} von ${of} Sternen`,
    starsEarned: (stars: number) => `+${stars} ⭐`,
    noStars: 'Diesmal kein Stern. Ab der Hälfte richtig gibt es einen!',
    streakDay: (days: number) => (days === 1 ? 'Dein erster Tag – morgen geht die Serie weiter!' : `${days} Tage in Folge! 🔥`),
    newBadge: 'Neues Abzeichen!',
    newBadges: 'Neue Abzeichen!',
    goalLabel: 'Dein Ziel',
    goalProgress: (earned: number, stars: number) => `${Math.min(earned, stars)} von ${stars} ⭐`,
    goalMissing: (missing: number) => `noch ${missing} ⭐`,
    goalBar: (title: string) => `Fortschritt zum Ziel ${title}`,
    goalReachedShort: 'Geschafft! Zeig das deinen Eltern.',
    celebrationTitle: 'Ziel erreicht!',
    celebrationText: (stars: number, title: string) => `Du hast ${stars} ⭐ gesammelt. Das heißt: ${title}!`,
    celebrationHint: 'Zeig das deinen Eltern.',
    celebrationClose: 'Juhu!',
    shelfTitle: 'Deine Abzeichen',
    shelfCount: (earned: number) => (earned === 1 ? '1 Abzeichen' : `${earned} Abzeichen`),
    locked: 'Noch nicht geschafft',
    earnedOn: (date: string) => `Verdient am ${date}`,
    badge: {
      'first-perfect': { icon: '🎯', name: 'Volltreffer', how: 'Ein Quiz ohne einen Fehler' },
      'topic-mastered': { icon: '🏆', name: 'Thema gemeistert', how: 'Alle Fragen eines Themas gelernt' },
      'streak-7': { icon: '🔥', name: '7-Tage-Serie', how: '7 Tage in Folge gelernt' },
      'stars-100': { icon: '🌟', name: '100 Sterne', how: '100 Sterne gesammelt' },
    },
    topicMastered: (topic: string) => `${topic} komplett gelernt`,
  },
} as const

export type Strings = typeof de
