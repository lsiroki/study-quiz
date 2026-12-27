/**
 * The learning schedule (D-19): how many questions a topic gets, how many quiz rounds a day with
 * how many questions, and how the Leitner boxes space the questions out. Tuned so that a child
 * learns a topic's questions (every one in the last box) within a week of the first quiz on it;
 * `schedule.test.ts` checks that goal on simulated children (`simulate.ts`).
 */
export interface Schedule {
  /** Questions to generate from one upload (and for one top-up). */
  questionsPerUpload: number
  /** Quiz rounds a day per topic, at most ("Runde 2 von 3"). */
  roundsPerDay: number
  /** Questions in a round, at most; a round has fewer when not as many are due or new. */
  questionsPerRound: number
  /**
   * Days until a card in each box is due again, from box 1 up; 0 means later the same day, in the
   * next round. There are as many boxes as intervals; the last box means mastered.
   */
  intervals: readonly number[]
  /** The goal: every question mastered within this many days of the first quiz on the topic. */
  learnDays: number
  /**
   * New questions are brought in over this many first days, so that the last ones still have the
   * time to reach the last box before `learnDays` are over.
   */
  introduceDays: number
}

export const SCHEDULE: Schedule = {
  questionsPerUpload: 30,
  roundsPerDay: 3,
  questionsPerRound: 10,
  // Box 1: later today. Boxes 2 and 3: the next day. Box 4: mastered, back after a week.
  intervals: [0, 1, 1, 7],
  learnDays: 7,
  introduceDays: 2,
}

/** The box that means mastered: the last one. */
export const masteredBox = (schedule: Schedule = SCHEDULE): number => schedule.intervals.length
