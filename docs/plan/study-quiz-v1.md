# Study Quiz: plan for the first version

Status: in progress; W2 (app skeleton, demo mode, PWA, Pages deploy) and W3 (quiz engine) built
(2026-12-27)

## Goal

A study app for children aged about 10 to 13: a parent or the child uploads study material
(photos of textbook or notebook pages, PDFs), organised by topic; the app uses AI to make quizzes
from it and rewards good results. One upload gives many days of different quizzes. The newest
topic is the default, older topics stay available. Hosting and AI cost nothing, and all data lives
in a Google Drive folder of the parent's. The app's interface, the quizzes and the AI's output are
in German; code, comments and docs are in English.

Success looks like this:

- A parent photographs four pages about "Flüsse Europas" on the tablet, and a minute later the
  topic has about 30 questions.
- The child opens the app on their own device every day and plays up to three rounds of 10
  questions; missed questions come back in the next round and on the next days, and within a week
  of starting the topic the child knows its questions (D-19), while mastered ones come back rarely.
- After two weeks on one topic the questions still do not repeat themselves endlessly: the app has
  topped the bank up by itself.
- Stars, a streak, badges and a goal the parent set ("150 ⭐ = Eis") make the child want to come
  back.
- Nobody pays anything: no server, no database, no paid API.

## Users and context

- **Children (about 10–13)**, each with their own Google account, on a tablet, phone or computer.
  They answer quizzes, see their stars and topics, and may upload material themselves.
- **A parent**, with their own Google account: owns the Drive folder, sets up the children, the
  Gemini key and the reward goals, uploads material, and sees every child's results.
- **Scale:** one family, a handful of children, tens of topics.
- **Language:** everything the user sees is German (de-DE). Code, comments, docs and commit
  messages are English.

## Decisions

- **D-1: Static app, no server of our own (variant A).** GitHub Pages only serves the built files
  (HTML, JS, CSS, icons); it never runs code or stores data. The whole app runs in the browser of
  the child's or parent's device, which talks directly to three Google services:
  - **Google sign-in** (Google Identity Services) gives the app a short-lived access token for the
    signed-in user's Drive.
  - **Google Drive API** holds all data: material, question banks, progress, settings and the
    Gemini key.
  - **Gemini API** reads the material and writes questions.
- **D-2: Each child has their own Google account.** The parent's `Study Quiz/` folder is shared
  with each child's account as **editor**, since the children write their own progress and may
  upload.
- **D-3: The Gemini key is stored in the Drive folder.** The parent enters it once; the app writes
  it to `Study Quiz/settings/gemini-key.json`; every family device reads it from there and keeps a
  copy in `localStorage` for offline use. Changing or removing it in the parent settings updates
  the file. Accepted consequence: a child could open that file in Drive and see the key, or edit
  their own progress file by hand; both are fine for a family app, and the worst a leaked key can
  do is use up the free daily quota. Not done: encrypting the key with the parent PIN (a 4-digit
  PIN is guessed in milliseconds, so it would only look secure).
- **D-4: A question bank with spaced repetition**, not a new AI quiz every day. AI runs only on
  upload and top-up; the daily quiz is drawn from the bank and graded locally.
- **D-5: Only auto-graded question types** (multiple choice, true/false, fill-in, matching or
  ordering). Grading needs no AI.
- **D-6: One progress file per child and topic.** Two children never write the same file; one
  child on two devices at once means the last write wins, which is acceptable.
- **D-7: The Drive scope is decided by a spike** at the start of the build (W1, see "Risks").
  The scope is one config value either way.
- **D-8: Variants not taken.** *B* (a Cloudflare Worker proxy holding one shared key) is the only
  way to keep the key out of the children's reach and is worth it only if the app is shared with
  other families; because the AI sits behind the `QuestionGenerator` interface, it can be added
  later without changing the rest. *C* (browser-only storage) is dropped: the owner wants Drive and
  progress across devices.
- **D-9: The app is called "Lernquiz" on screen** (title, home-screen icon, manifest); "Study
  Quiz" stays the name of the repository and of the Drive folder. It lives in `de.app.name`, so a
  rename is one line.
- **D-10: Demo mode and build-time configuration.** The app runs on `MemoryStore`,
  `FakeGenerator`, `DemoAuth` and the sample data when it is built without a Google OAuth client
  ID, or with `?demo` in the URL (`src/config.ts`, `src/services.ts`). The client ID comes from
  the build environment (`VITE_GOOGLE_CLIENT_ID`; on GitHub the repository's Actions variable
  `GOOGLE_CLIENT_ID`), so the repository holds no configuration of the owner's. Until W7 builds
  `DriveStore` and Google sign-in, every start runs in demo mode.
- **D-11: The service worker asks before updating.** A new version is cached in the background
  and the app shows "Eine neue Version ist da. Jetzt aktualisieren" instead of reloading by itself,
  so a child is never thrown out of a running quiz.
- **D-12: One workflow checks and deploys.** `.github/workflows/deploy.yml` runs lint, typecheck,
  tests and the build on every push and pull request, and deploys `main` to GitHub Pages with the
  base path `/<repository>/`. The one-time Pages setup on GitHub is in `README.md` ("Deploy").
- **D-13: The question model** is `src/quiz/model.ts`: the five types `mc` (choices + index),
  `tf` (boolean), `fill` (accepted answers, the first one shown as correct), `match` (pairs) and
  `order` (items in their correct order). `validateQuestions` (`src/quiz/validate.ts`) runs on
  everything from outside the app (Gemini, a hand-edited file): strict on what grading needs (a
  prompt, a valid answer, at least two choices, pairs or items that are all different, unique
  ids), lenient on metadata (a missing difficulty becomes 2, a missing explanation an empty one, a
  missing `createdAt` the time of validation). Broken questions are dropped with a reason.
- **D-14: Lenient fill-in comparison** (`src/quiz/grade.ts`): case, ä/ö/ü/ß written as
  ae/oe/ue/ss (either way round), runs of spaces, quotes at both ends and `. , ! ? ; : …` at the
  end are ignored. A leading minus and punctuation inside the answer ("-5", "1/2", "3,5") count,
  since they can change the answer. Matching and ordering count as right only when all of it is
  right (no partial credit).
- **D-15: Leitner rules** (`src/quiz/leitner.ts`, intervals from D-19): days are the child's local
  calendar days. A new question answered correctly goes to box 2; each correct answer on or after
  its due day moves it up a box; a wrong answer sends it to box 1, due again the same day (the
  next round). A correct answer *before* the due day (a round beyond the day's, a mixed review)
  does not move it up, so repeating rounds cannot master a topic in a day.
- **D-16: Picking** (`src/quiz/pick.ts`): a round of a topic's daily quiz takes the new questions
  the pace of D-19 asks for (round-robin by difficulty), fills the rest with due questions (most
  overdue and lowest box first), and any room left with more new ones. It does not fill up with
  questions not yet due: answering early can only move a question back, never up, and in the
  simulations that slowed learning down, so a round simply has fewer questions, and none when
  nothing is due or new ("Für heute geschafft"). The round is shown in a mixed order of difficulty
  (easy, medium, hard, …). "Gemischte Wiederholung" takes due questions from all topics in turn (no
  topic crowds out the others); it never takes new questions, which stay for their topic's quiz.
- **D-17: Mastery and top-up** (`src/quiz/mastery.ts`): the mastery bar's `level` counts each
  question by its box (new and box 1 = 0, the last box = 1), so it moves with every step up, not
  only when a question is mastered; `mastered` counts the last box. A topic needs a top-up for a
  child once the child's learning week on it (D-19) is over and fewer than 15 of its questions are
  unmastered; a top-up asks for as many questions as an upload (30), which come in over two days
  again, counted from the day they were made.
- **D-18: The progress file** `<Topic>/progress-<childId>.json` is `{ version, started, cards }`:
  the day of the child's first answer on the topic, and one card per answered question (box, due
  day, the day it was first answered, times seen and correct, last answer). Quiz history and stars
  are added by W4 and W5.
- **D-19: A topic is learned within a week** (the owner's goal; `src/quiz/schedule.ts`). The
  schedule: **30 questions per upload** (and per top-up), **up to 3 rounds a day of up to 10
  questions**, and **4 boxes**: box 1 comes back later the same day (the next round), boxes 2 and 3
  the next day, box 4 is mastered and comes back after a week. A question is mastered after right
  answers on three days in a row. New questions come in over the first two days (about 15 a day,
  spread over the rounds), so even the last ones have the days to climb. Chosen by simulating
  children through the week (`src/quiz/simulate.ts`, checked in `schedule.test.ts`): a typical
  child (60 % right on a new question, more with every box) masters about 95 % of the questions by
  day 7, a quick one all of them, a slow one about 85 %; with only two rounds a day a typical child
  reaches about 80 %. That is about 20 answers a day on average (at most 30, on the first days),
  roughly 10 to 15 minutes. 50 questions per upload were tried and dropped: a week would then need
  about 33 answers a day, and a slow child would still not get there. The first plan's five boxes
  (1, 2, 4, 8, 16 days) were dropped too: they spread a question over more than two weeks.

## Architecture

### Stack

- Vite + TypeScript + React, unit tests with Vitest.
- A PWA: a service worker caches the app shell, so the app installs on a tablet or phone and opens
  offline. Responsive and touch-friendly (large tap targets, works one-handed on a phone).
- A GitHub Action builds and deploys to GitHub Pages on every push to `main`. GitHub Pages is free
  for public repositories (a private one needs a paid plan); the repository holds no secrets
  (the OAuth client ID is public by nature, the Gemini key lives in Drive), so it can be public.

### Code layout

Layers with interfaces, so that each can be mocked in tests and used before the Google setup
exists:

- `src/auth/`: Google sign-in (Google Identity Services token client), token refresh, the
  signed-in account's e-mail.
- `src/storage/`: a `Store` interface (read/write JSON, list topics, upload and list material
  files) with `DriveStore` and `MemoryStore` (development, tests, demos), plus an IndexedDB cache
  in front of either.
- `src/ai/`: a `QuestionGenerator` interface with `GeminiGenerator` (prompt, JSON schema,
  retries, friendly errors) and `FakeGenerator` (canned German questions, for development).
- `src/quiz/`: pure logic, no I/O, fully unit-tested: question model and validation, answer
  comparison, Leitner boxes, picking the daily 10, mastery, mixed review, when to top up.
- `src/rewards/`: pure logic: stars, streak, badges, reward goal.
- `src/ui/child/` and `src/ui/parent/`: the screens; `src/ui/i18n/de.ts` holds every visible
  string (German), so no German text is scattered through components.

Which implementations are used is chosen at start-up: with no Google configuration (or with
`?demo` in the URL) the app runs on `MemoryStore` and `FakeGenerator` with sample data, so it can
be developed, tested and shown without any Google account.

### Data in Drive

```
Study Quiz/
  app.json                  profiles (children, their Google account e-mails), reward goals,
                            badges earned, parent PIN hash, settings, schema version
  settings/gemini-key.json  { "key": "…" }
  <Topic>/
    topic.json              title, created at (the newest topic is "Heute")
    material/               the uploaded photos (scaled) and PDFs, one subfolder per upload
    questions.json          the question bank
    progress-<childId>.json that child's Leitner boxes, answer history, stars on this topic
```

A question in `questions.json` (the exact model is `src/quiz/model.ts`, see D-13):

```text
{
  "id": "q-…", "type": "mc" | "tf" | "fill" | "match" | "order",
  "prompt": "Welcher Fluss fließt durch Budapest?",
  "choices": ["Rhein", "Donau", "Elbe"], "answer": …, "accepted": ["Donau"],
  "difficulty": 1 | 2 | 3, "source": "Seite 2", "explanation": "Die Donau …",
  "upload": "<upload id>", "createdAt": "…"
}
```

Every JSON file carries a `version` so later releases can migrate it.

### Data flows

1. **Upload** (the parent, or a child in their own account): pick or take photos, or pick PDFs →
   scale photos down in the browser (long side ≤ 2000 px, JPEG) → save them to
   `<Topic>/material/<upload>/` → send them to Gemini → about 30 questions as JSON → validate →
   save as `questions.json` (appended to on a later upload to the same topic).
2. **Daily quiz** (child): load `questions.json` and that child's progress file (from the cache,
   then refreshed from Drive) → pick a round of up to 10 → grade answers locally → update Leitner
   boxes, stars and streak → write the progress file back to Drive (queued while offline).
3. **Top-up:** once the child's week on a topic is over and fewer than about 15 of its questions
   are unmastered for that child →
   Gemini gets the material plus the existing questions → about 30 new, non-repeating questions are
   appended. This can run on a child's device, with the shared key.

### Accounts and sharing

- The parent signs in first; the app creates `Study Quiz/` in the parent's Drive and `app.json`.
- The parent adds each child (name, avatar, Google account e-mail) and shares the folder with that
  account as editor; the app does it through the Drive permissions API, or shows the steps in
  Drive as a fallback.
- On a child's device the child signs in with their own account; the app finds the folder under
  "Shared with me" and the child confirms it once.
- The profile picker preselects the child whose account is signed in; on the parent's account it
  shows every child, and the parent overview shows all of their progress.

### Gemini

- Free tier, a Flash model (the model name is a config value, since Google renames them). The key
  comes from a Google Cloud project **without a billing account**, so it can never cost money.
- Photos and PDFs go to Gemini directly as inline data; it reads them without separate OCR.
  Uploads too large for one request (about 20 MB) are split into several requests.
- Structured output with a JSON schema, so the bank always parses; the app still validates every
  question and drops broken ones.
- The prompt asks for German questions suited to ages 10–13, using only what the material says,
  tagged with type, difficulty and source, each with a one-line explanation.
- Free-tier limits are roughly 10 requests a minute and a few hundred a day; AI runs only on upload
  and top-up, so that is enough. A 429 or a network error gets a friendly German message and a
  later retry.
- Free-tier inputs may be used by Google for training: the material is school material, not
  personal data, and the parent settings say so in one line.

## How quizzes work

- **Upload:** the parent area has "Neues Thema" and "Material hinzufügen". Photos come from the
  device camera or as files, several pages at once; PDFs too. The pages of one upload belong
  together.
- **Question bank:** about 30 questions per upload, of these types, all graded without AI:
  - multiple choice
  - true/false
  - fill-in, with a list of accepted answers and lenient comparison: case, umlauts written as
    ae/oe/ue/ss, extra spaces and punctuation at the ends
  - matching and ordering
- **Daily quiz:** up to 3 rounds a day of up to 10 questions, so that a topic is learned within a
  week (D-19). Four Leitner boxes: box 1 comes back later the same day, boxes 2 and 3 the next
  day, box 4 = mastered, back after a week. A missed question goes back to box 1 and comes back in
  the next round; new questions come in over the first two days; each round mixes difficulties.
- **Feedback** after each answer: right or wrong, the correct answer, and the one-line explanation.
- **Top-up:** automatic once the child's week on the topic is over and fewer than about 15
  questions are unmastered; "Neue Fragen erzeugen"
  in the parent area does it on demand.
- **Topics:** the newest topic is "Heute", the default on the child's home screen. The topic list
  shows each older topic with a mastery bar and starts a quiz from it. "Gemischte Wiederholung"
  draws due questions from all topics.
- **Rewards:**
  - 1–3 stars per quiz by score (for example 1 star from 50 %, 2 from 70 %, 3 from 90 %)
  - a daily streak (a day counts with at least one finished quiz)
  - badges: first perfect quiz, topic mastered, 7-day streak, 100 stars
  - an optional real-world goal per child set by the parent ("150 ⭐ = Eis") with a progress bar
    and a celebration when it is reached; the parent then marks it redeemed and may set the next
- **Roles:** the parent area is behind a 4-digit PIN (a guard against curious children, not
  security). It holds upload, topics, the API key, sharing hints, rewards, and an overview of each
  child's results.

## Out of scope for the first version

- free-text answers graded by AI
- reading questions aloud
- Word and Google Docs files as material
- sharing with other families (variant B)

## Risks

- **Drive scope across accounts (the main technical risk).** The minimal `drive.file` scope only
  lets the app open files the *signed-in user* created with the app or picked in Google's file
  picker; forum reports say picking a folder does not grant access to the files in it. So a
  child's sign-in may not read material and questions the parent's sign-in created, and the
  official docs are not clear either way. W1 tests it with two Google accounts:
  - if it works, keep `drive.file`;
  - if not (likely), use the full `drive` scope with the Google Cloud OAuth app left in
    **"Testing" mode**, the family's accounts (up to 100) listed as test users. That is free and
    needs no Google verification; each account clicks through a "Google hasn't verified this app"
    warning once, and the app could technically see all of that account's Drive, while it only
    ever touches `Study Quiz/`. Testing-mode tokens for sensitive scopes may also need signing in
    again after about a week; W1 notes whether that happens.
- **The owner's manual Google setup** (OAuth client, test users, Gemini key, the GitHub
  repository for Pages) comes before any end-to-end test. Until then every package is built and
  shown against `MemoryStore` and `FakeGenerator`.
- **Quality of the generated questions** has to be checked on real material and the prompt tuned
  (W10).

## Rules for every workstream

- Every user-visible string is German and lives in `src/ui/i18n/de.ts`; code, comments, docs and
  commit messages are English.
- Pure logic (`quiz/`, `rewards/`) has no I/O and is covered by unit tests; UI and Google code go
  through the `Store`, `QuestionGenerator` and auth interfaces only.
- Tests and demos never need a real Google account: they run on `MemoryStore` and
  `FakeGenerator` with the sample data.
- Each package leaves the app working and deployed, and updates `.obeya/settings.json` (setup,
  checks, how to run it) and `docs/setup.md` where it changes them.

## Workstreams

Each package lands on its own. W1 needs the owner's Google setup; W2 to W6 do not, and can start
while it is under way.

- [ ] **W1:** Drive-scope spike and Google setup guide. `docs/setup.md` with the owner's steps: a Google Cloud project without billing, the OAuth consent screen in Testing mode with the family's accounts as test users, a web OAuth client ID with `http://localhost:5173` and the Pages address as JavaScript origins, enabling the Drive API, and a Gemini key from Google AI Studio in the same billing-free project. A minimal spike page (`spike/`, outside the app) that signs in with a given scope, creates a folder and a file as the parent, and, signed in as the second account after the folder is shared, tries to list, read and write those files. The owner runs it with two test accounts; the result (works with `drive.file` or needs `drive`, whether Testing mode asks for sign-in again after a week) goes into this plan as a decision and sets the scope value.
- [x] **W2:** App skeleton, PWA and Pages deploy. Vite + TypeScript + React app with the code layout above, the `Store`, `QuestionGenerator` and auth interfaces with `MemoryStore` and `FakeGenerator`, sample data (two children, three topics with German questions), the German string file, a responsive empty home screen, the web app manifest and icons, a service worker caching the app shell (opens offline), Vitest, lint and typecheck, a GitHub Action deploying `main` to GitHub Pages (base path set for the repository's Pages address), and `.obeya/settings.json` filled in with setup, checks and how to run the app.
- [x] **W3:** Quiz engine. Pure logic in `src/quiz/` with unit tests: the question model and its validation (drops broken questions), answer comparison for every type (fill-in: case, ae/oe/ue/ss, spaces, end punctuation; matching and ordering), Leitner boxes and their intervals, picking the daily 10 (due first, then new, mixed difficulty; changed by D-19 to up to 3 rounds a day of 10), mastery per topic and child, mixed review across topics, and the top-up threshold (fewer than about 15 unmastered).
- [ ] **W4:** Child screens. On the sample data: profile picker, home with "Heute" (the newest topic) and "Quiz starten (10 Fragen)", the day's rounds (up to 3, D-19: "Runde 2 von 3", and "Für heute geschafft" once a round has nothing left), the topic list with mastery bars and "Gemischte Wiederholung", the quiz screen for every question type (touch-friendly, also drag or tap for matching and ordering), feedback after each answer with the correct answer and the explanation, and the result screen; progress saved through the `Store`.
- [ ] **W5:** Rewards. Pure logic in `src/rewards/` with unit tests (stars by score, daily streak, badges: first perfect quiz, topic mastered, 7-day streak, 100 stars; reward goal progress) and the UI: stars and streak in the header, stars and new badges on the result screen, a badge shelf, the reward goal's progress bar and a celebration when it is reached.
- [ ] **W6:** Parent area. Behind a 4-digit PIN (set on first use, stored as a hash in `app.json`): children's profiles (name, avatar, Google account e-mail), reward goals per child with "eingelöst" (redeemed) and the next goal, an overview of each child's results per topic (mastery, recent quizzes, streak), topic management (rename, delete, which is "Heute"), and the Gemini key field with the one-line note about free-tier training. All on `MemoryStore`.
- [ ] **W7:** Google sign-in and Drive storage. `auth/` with Google Identity Services (token client, refresh before expiry, sign-out) using the scope from W1; `DriveStore` implementing `Store` (folder creation on the parent's first sign-in, `app.json`, topics, material, questions, progress files); sharing the folder with each child's account from the parent area (or the steps in Drive as a fallback); on a child's account, finding the folder under "Shared with me" and confirming it once; preselecting the signed-in child's profile; the IndexedDB cache (read from cache, refresh from Drive, queue writes while offline, last write wins); the Gemini key read from and written to `settings/gemini-key.json` with a `localStorage` copy. Tested end to end with the owner's accounts.
- [ ] **W8:** Upload and question generation. "Neues Thema" and "Material hinzufügen" (parent area, and for a child in their own account): camera capture and file picking, several pages at once, PDFs; scaling photos in the browser (long side ≤ 2000 px, JPEG); saving to `<Topic>/material/<upload>/`; `GeminiGenerator` with the German prompt for ages 10–13, the JSON schema, validation, splitting large uploads, retries, and friendly German messages for a missing key, a 429 or no network; about 30 questions saved to `questions.json`; progress shown while it works; the new topic becomes "Heute".
- [ ] **W9:** Top-up. Automatic top-up when a child's week on a topic is over and fewer than about 15 of its questions are unmastered (`needsTopUp`) (run in the background on that child's device, once at a time), "Neue Fragen erzeugen" in the parent area, the existing questions passed to Gemini so the new ones do not repeat them, a duplicate check on the result before about 30 questions are appended, and a quiet retry later when the quota is used up.
- [ ] **W10:** Family rollout and question quality. The owner's setup done end to end following `docs/setup.md` (fixing the guide where it falls short), the app installed on the children's devices, real material uploaded, the generated questions reviewed with the owner (correct, German, age-appropriate, only from the material, a good mix of types and difficulty) and the prompt tuned until they are; `docs/setup.md` finished with everyday use (adding a child, changing the key, what to do on a 429 or an expired sign-in).
