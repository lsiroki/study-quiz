# Study Quiz: plan for the first version

Status: in progress; W2 (app skeleton, demo mode, PWA, Pages deploy), W3 (quiz engine), W4
(child screens), W5 (rewards), W6 (parent area) and W7 (Google sign-in, Drive, offline cache)
built (2026-12-27); the snake game as a reward (W11), W8 (upload and question generation) and W9
(top-up) built (2026-12-28)

## Goal

A study app for children aged about 10 to 13: a parent or the child uploads study material
(photos of textbook or notebook pages, PDFs), organised by topic; the app uses AI to make quizzes
from it and rewards good results. One upload gives many days of different quizzes. The newest
topic is the default, older topics stay available. Hosting and AI cost nothing, and each child's
data lives in a folder in that child's own Google Drive. The app's interface, the quizzes and the
AI's output are in German; code, comments and docs are in English.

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
  They answer quizzes, see their stars and topics, and may upload material themselves. Each
  child's topics, material, questions and progress live in that child's own Drive (D-20).
- **A parent** owns the Google Cloud project (OAuth client, Gemini key) and works in the app's
  parent area on the child's device, signed in with the child's account, behind a PIN: uploads
  material, sets the Gemini key and the reward goals, and sees that child's results. The
  parent's own Google account plays no part in the app.
- **Scale:** one family, a handful of children, tens of topics.
- **Language:** everything the user sees is German (de-DE). Code, comments, docs and commit
  messages are English.

## Decisions

- **D-1: Static app, no server of our own (variant A).** GitHub Pages only serves the built files
  (HTML, JS, CSS, icons); it never runs code or stores data. The whole app runs in the browser of
  the child's device, which talks directly to three Google services:
  - **Google sign-in** (Google Identity Services) gives the app a short-lived access token for the
    signed-in child's Drive.
  - **Google Drive API** holds all data: material, question banks, progress, settings and the
    Gemini key.
  - **Gemini API** reads the material and writes questions.
- **D-2: Each child has their own Google account** and the app keeps that child's data in their
  own Drive (revised by D-20; the first plan had one folder in the parent's Drive, shared with
  each child).
- **D-3: The Gemini key is stored in the child's Drive folder.** The parent enters it once per
  child, in the parent area on that child's device; the app writes it to
  `Study Quiz/settings/gemini-key.json` in the child's Drive; each of that child's devices reads it
  from there and keeps a copy in `localStorage` for offline use. Changing or removing it in the
  parent settings updates the file. Accepted consequence (confirmed by the owner, 2026-12-27): a
  child could open that file in Drive and see the key, or edit their own progress or the PIN hash
  by hand; both are fine for a family app, and the worst a leaked key can do is use up the free
  daily quota. Not done: encrypting the key with the parent PIN (a 4-digit
  PIN is guessed in milliseconds, so it would only look secure).
- **D-4: A question bank with spaced repetition**, not a new AI quiz every day. AI runs only on
  upload and top-up; the daily quiz is drawn from the bank and graded locally.
- **D-5: Only auto-graded question types** (multiple choice, true/false, fill-in, matching or
  ordering). Grading needs no AI.
- **D-6: One progress file per child and topic.** A child's Drive holds only that child's data
  (D-20), so no two children ever write the same file; one child on two devices at once means the
  last write wins, which is acceptable.
- **D-7: The Drive scope is decided by a spike** at the start of the build (W1). Decided by the
  owner instead, see D-20; the spike (`spike/`, run as `docs/setup.md` describes) now only checks
  what D-20 leaves open.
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
  `GOOGLE_CLIENT_ID`), so the repository holds no configuration of the owner's. With a client ID
  the app runs on Google (D-25).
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
  child once the child's learning week on it (D-19; counted as D-28 says) is over and fewer than
  15 of its questions are unmastered; a top-up asks for as many questions as an upload (30), which come in over two days
  again, counted from the day they were made.
- **D-18: The progress file** `<Topic>/progress-<childId>.json` is
  `{ version, started, cards, history }`: the day of the child's first answer on the topic, one
  card per answered question (box, due day, the day it was first answered, times seen and correct,
  last answer), and one `history` entry per finished quiz that asked from the topic (added by W4,
  `src/quiz/rounds.ts`: id, `daily` or `mixed`, day, finished at, questions asked and answered
  right). A mixed review adds an entry to every topic it drew from, all under one quiz id, each
  with that topic's counts. A file without `history` reads as an empty one. W5 adds the quiz's
  `stars` to each entry (the same on every entry of a mixed review, D-22).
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
- **D-20: Data in each child's own Drive, with the `drive.file` scope only** (owner, 2026-12-27).
  The full `drive` scope is out of the question: the app must not be able to see a whole Drive.
  A set of topics belongs to one child and is never shared with other children, so nothing is
  shared between accounts at all:
  - On a child's first sign-in the app creates `Study Quiz/` in that child's My Drive; on another
    device of the same child it finds the folder by name. With `drive.file` the app sees exactly
    the files it created in that account, which is all it needs.
  - The child uploads material, or the parent does it in the parent area on the child's device.
    The parent PIN hash, the reward goal and the Gemini key live in the child's folder too.
  - The parent sees a child's results on that child's device; there is no overview of all
    children in one place. Demo mode's sample data keeps its two children, which stand for two
    children's accounts.
  - The scope value is `https://www.googleapis.com/auth/drive.file`. The OAuth app stays in
    Testing mode with each child's account as a test user. The W1 spike confirmed it with a real
    child's account (D-24).
- **D-21: The child screens** (`src/ui/child/`, W4). The profile picker ("Wer lernt heute?")
  is skipped when there is only one child, as on Google, where each account holds one child
  (D-20); demo mode's two sample children show it. The home screen
  shows "Heute" (the newest topic) with its mastery bar, "Runde n von 3" and "Quiz starten (n
  Fragen)", which names the round's real number of questions (a round has fewer than 10 when not
  as many are due or new), or "Für heute geschafft!" once the day's three rounds are played or the
  next one would be empty; below it "Gemischte Wiederholung" (startable only when something is
  due) and the other topics, each with its mastery bar, its round and "Üben". Multiple choice and
  true/false ("Stimmt" / "Stimmt nicht") are answered with one tap; fill-in, matching and ordering
  with "Prüfen". Matching and ordering use slots and a pool of tiles: drag a tile onto a slot (or
  back to the pool; onto a filled slot, the two swap), or tap a tile and it goes into the
  highlighted slot (the first free one, or the one tapped last); tapping a filled slot takes its
  tile out. Each answer is graded, its Leitner card moved and the progress file written at once,
  so stopping halfway ("Beenden") keeps the answers given; a round counts (in `history`) only once
  it is finished. Feedback after each answer: right or wrong, the correct answer when wrong, and
  the explanation. The result screen shows the score, the questions that come back, and "Weiter
  mit Runde n von 3" while the topic has a round left today.

- **D-22: Rewards** (`src/rewards/`, W5). Pure logic; the UI only shows what it works out.
  - **Stars:** 1 from 50 % right, 2 from 70 %, 3 from 90 %, none below 50 % (an empty quiz has
    none). They are worked out when a quiz is finished and kept in its history entries (D-18), so
    changing the thresholds later does not change stars already earned; an entry without them
    gets them from its score. A mixed review counts once, with its topics' counts added up.
  - **Streak:** a day counts with at least one finished quiz. The current streak runs up to today,
    or up to yesterday while today has no quiz yet (so it is not 0 in the morning); it is 0 once a
    whole day was missed. Stars and the streak are not stored: they follow from the history.
  - **Badges:** "Volltreffer" (a quiz with every answer right), "Thema gemeistert" (one per topic,
    once all its questions are in the last box), "7-Tage-Serie" (the longest streak reaches 7
    days) and "100 Sterne" (100 stars in all). Once earned a badge is kept, with the day it was
    earned, even if what earned it no longer holds (a topic topped up with new questions).
  - **Reward goal:** the parent's goal ("150 ⭐ = Eis") counts the stars of quizzes finished since
    it was set; the bar fills up to it. The quiz that reaches it shows a celebration once, and the
    goal stays "Geschafft! Zeig das deinen Eltern." until the parent marks it redeemed and sets
    the next one (W6).
  - **Where it lives:** `rewards-<childId>.json` in the child's folder, `{ version, badges, goal }`
    (W6 adds `redeemed` and `deletedTopics`, D-23),
    separate from `app.json` so that writing a new badge from the child's screens never touches
    the profile, PIN or settings the parent area writes.
  - **Screens:** stars and streak in the header while a child is picked; on the result screen the
    quiz's stars (popping in), "+n ⭐", the streak's new day, new badges, the goal's bar and the
    celebration (confetti; no animation with reduced motion); on the home screen the goal card
    after "Heute" and the badge shelf at the end, the badges not yet earned greyed out with how
    to earn them.
  - **Demo data:** Mia starts fresh with a goal of 150 ⭐. Ben has a past week played through the
    real engine (`src/sample/sampleHistory.ts`, counted back from today): 24 stars, a six-day
    streak, "Volltreffer" and "Thema gemeistert" for "Die Römer", "Bruchrechnen" due again, and
    "25 ⭐ = Kinoabend" one star short, so one good quiz shows the seven-day badge and the
    celebration.

- **D-23: The parent area** (`src/ui/parent/`, W6).
  - **Way in:** "🔒 Elternbereich" at the foot of the child's home screen (and of the profile
    picker while the account has no child yet). It opens for the child on screen; "Fertig" goes
    back to that child's home and locks it again.
  - **PIN:** 4 digits, chosen on first use (entered twice; a mismatch starts over) and changeable
    under "Einstellungen". `app.json` keeps `pin: { salt, hash }`, SHA-256 of `<salt>:<pin>`
    (`src/auth/pin.ts`), so the PIN is not readable in Drive; it remains a guard against curious
    children, not security (D-3). No lock-out after wrong tries. A forgotten PIN is removed by
    hand in `app.json` (`docs/setup.md`).
  - **Tabs:** "Übersicht" (stars, current and longest streak, the last seven days, each topic's
    mastery bar with mastered / learning / new and when it was last played, the last 8 quizzes),
    "Ziel", "Themen", "Profil" (name and one of 16 animal avatars; on an account without a child
    it creates the profile, and the other tabs appear once it exists), "Einstellungen" (the Gemini
    key with the free-tier training note, the PIN).
  - **Reward goal:** a reached goal is marked "eingelöst"; it moves to `redeemed` (shown as "Schon
    eingelöst") and the form for the next goal appears, prefilled with the last goal's stars; the
    next goal counts stars from the moment it is set. A goal not yet reached can be changed (it
    keeps counting from when it was set, so stars earned towards it stay) or removed.
  - **"Heute":** the parent can make any topic "Heute". `topic.json` gets `todayAt`; "Heute" is
    the topic with the latest `todayAt` or `createdAt`, so a topic uploaded later (W8) becomes
    "Heute" by itself; the others stay newest first (`sortTopics`, `src/storage/topics.ts`).
  - **Rename** changes only the title in `topic.json`; the folder name stays, since it is the
    topic's id in progress files, quiz history and badges.
  - **Delete** (after a confirmation) removes the topic's folder: questions, material and progress.
    The stars and the streak the child earned on it stay: before deleting, each child's quiz
    history on the topic moves into `deletedTopics` of their rewards file, which counts for stars,
    the streak and the goal (never for "Thema gemeistert"); badges stay anyway.
  - **Gemini key:** pasted, saved to `settings/gemini-key.json`, shown afterwards only by its last
    four characters, replaceable and removable (`src/storage/geminiKey.ts`), with a copy in
    `localStorage` (D-25).

- **D-24: The W1 spike's result** (owner's run, 2026-12-27, with a child's account supervised by
  Family Link, in Testing mode, the account a test user).
  - **A Family Link account may sign in**, after the parent approves Study Quiz in Family Link
    once; the parent's approval is one of the setup steps (`docs/setup.md`, "Children's
    accounts").
  - **`drive.file` is enough:** the token carried `drive.file` alone, and in the child's My Drive
    the spike created a folder, `app.json`, a topic folder ("Flüsse Europas") with
    `questions.json` and `progress.json`, listed the folder, read `questions.json`, changed it
    and read the change back. As a new device, without what the page remembered, it found the
    folder by name and read its question bank. W7 can build `DriveStore` this way.
  - **Still open: sign-in again after a week.** The first sign-in was on 2026-12-27; on or after
    2027-01-03 the owner runs the spike's step 4 in the same browser. That check was split off
    to a card of its own, so W1 does not wait a week; its answer goes here.

- **D-25: Google sign-in, Drive and the offline cache** (W7).
  - **Sign-in** (`src/auth/GoogleAuth.ts`): the Google Identity Services token client with the
    `drive.file` scope alone (a token without it, because the Drive tick was removed on Google's
    consent screen, is refused with a message). The account comes from the Drive API's `about`,
    so no other scope is needed. A browser app gets no refresh token: a token lives an hour, and
    the account and the token are kept in `localStorage`, so a reload within the hour needs
    nothing. A few minutes before it expires the app asks for a new one silently (Google's popup
    opens and closes by itself), which browsers allow only right after a tap; it is only tried
    then. When that is not possible, the next start shows "Weiter als <e-mail>" (one tap, no
    account choice); in a running app a banner "Nicht mit Google verbunden … Verbinden" appears
    instead, so a quiz is never interrupted. Offline, the app opens from the cache without a token.
  - **Sign-out** ("Google-Konto" under "Einstellungen" in the parent area) forgets the account
    on the device and deletes its cache and key copy; everything stays in Drive. It warns when
    changes have not reached Drive yet. The grant at Google is kept, so signing in again needs no
    new consent and no new Family Link approval.
  - **`DriveStore`** (`src/storage/drive/`): `Study Quiz/` in My Drive, created on the first
    sign-in, found by name on another device (the oldest, should two devices have created one at
    once). With `drive.file` one listing of every file the app can see gives the whole tree;
    paths are resolved against that index, listed again when a path is missing (another device
    may have made it) and before topics and material are listed. Deleting moves to Drive's bin
    (restorable for 30 days). Rate limits and server errors are retried with a growing pause; a
    refused token is renewed once.
  - **The cache** (`src/storage/cache/CachedStore.ts`, IndexedDB, one database per account): a
    file is read from Drive the first time in a session and from the cache after that, since this
    device is then the only one writing; when the app comes back to the foreground or connects
    again it reads from Drive again (the child may have used another device). Writes go into the
    cache at once and into a queue kept in IndexedDB, sent to Drive in order, now or when the
    device is online or connected again; of several writes to one file only the last is sent.
    The last write wins (D-6). Offline, the topic list follows this device's own changes.
    Material files are not cached (only needed online, for Gemini). A banner says how many
    changes wait while offline.
  - **Gemini key copy:** `localStorage`, one per account; it answers when Drive cannot, and goes
    when the key is removed (also on another device, once Drive says so) or on sign-out.
  - **A simulated Google** for the development server only (`?google=fake`, `src/dev/`): an
    account picker instead of Google's popup and a Drive per account in the browser's
    `localStorage`, with a panel listing its files and a button adding the sample topics. It runs the real sign-in, Drive and cache code, so the flows can be tried and
    shown without an account; tests use the same simulated Drive (`FakeDrive`).
  - **Tested end to end** by the owner on 2026-12-27 with the child's Family Link account: the
    sign-in, `Study Quiz/` created in the child's Drive with `app.json`, the PIN and the profile,
    the Gemini key saved to `settings/gemini-key.json`, a second browser signing in with the same
    account and finding the same child, and a goal set offline that reached Drive once the device
    was online again.

- **D-26: A snake game as a reward after each quiz** (owner, 2026-12-28; W11). The child asked to
  play a game as a reward; the owner chose to give it **on top of** the stars, so stars, badges,
  the streak and the goal work as before.
  - **Play time:** 1 minute per star of the quiz just finished (`src/rewards/playTime.ts`), so a
    round brings 0 to 3 minutes; a quiz without stars brings none ("Mit Sternen gibt es auch
    Spielzeit für Snake."). The result screen shows "Belohnung: Snake!" with "🐍 Snake spielen
    (n Min.)"; the game is played then or not at all (play time is not saved up), once per quiz:
    back on the result screen it says "Snake gespielt!" and the next round is the way to more.
    Nothing about the game is stored. "Aufhören" ends it early.
  - **The game** (`src/game/snake.ts`, pure logic, unit-tested): a 20 × 20 field, the child's
    green snake against the computer's orange one, both starting 4 long, three apples on the field
    (+1 each). A head biting into the other snake's body cuts the rest off and the biter grows by
    it (bitten right behind the head, the whole snake is eaten). Head-on, the longer snake eats the
    shorter (which comes back at 4) and grows by half its length; equal ones both crash. Running into
    a wall or oneself crashes: the snake is off the field for about 1.5 s and comes back at half
    its length (at least 4), at home if free. When the time is up, the snake that was the longer at
    its longest wins (owner, 2026-12-28): each snake's record is kept through crashes and bites, so
    a crash or a bite just before the end costs no win; equal records are a draw.
  - **The computer** (`src/game/computer.ts`): heads for the nearest apple, keeps clear of walls,
    its own body, pockets too small for it and the head of a snake at least as long, and does not
    cross the four cells just ahead of the child's head where it can help it (else a child who
    never steers grows long by biting it, about one game in five once the record counts); it bites
    the child only when the child is in its way. To be beatable it makes a safe but aimless turn 15 %
    of the time and skips every fifth move. These two numbers are the knobs if it turns out too
    strong or too weak.
  - **Screen** (`src/ui/child/SnakeScreen.tsx`, a canvas): a move every 150 ms; steered by arrow
    keys or WASD, by swiping over the field, or by four on-screen buttons; a start card with the
    rules, the time left and both lengths above the field (with "Rekord n" beside a snake that has
    been longer), a short line on what just happened ("Happs! 3 Stücke für dich!"), "Pause" (also
    when the app goes to the background) and "Aufhören"; at the end who won with both records
    ("Am längsten war: Du: n · Computer: m"), and "Zurück zum Ergebnis". The start, pause and end
    cards lie on the field; where one needs more room than the square field (the start card on a
    phone), the field's frame grows downwards with it, so the card never covers the top bar and its
    button never lies under the on-screen buttons.

- **D-27: Upload and question generation** (W8).
  - **Where:** "Neues Thema" and "Material hinzufügen" on the child's home screen (a card
    "Neuer Lernstoff" after the topics; with no topic yet, "Neues Thema" in the "Heute" card) and
    in the parent area under "Themen" ("Neues Thema" at the top, "Material hinzufügen" per topic).
    Both run the same screen (`src/ui/upload/UploadFlow.tsx`); only the messages for a missing or
    refused key differ (the child is told to ask a parent).
  - **Picking:** "Foto machen" (the camera, `capture`) and "Fotos oder PDF wählen" (several files
    at once), up to 20 files per upload, shown as numbered thumbnails that can be removed. Photos
    are scaled in the browser as soon as they are picked: long side at most 2000 px, JPEG at
    quality 0.85, turned upright by their EXIF data (`src/upload/images.ts`), which makes a phone
    photo of a page about 100–500 KB. PDFs stay as they are, at most 14 MB each (one request);
    anything else is refused with a message.
  - **Saving:** `<Topic>/material/<upload>/`, the upload's id its local time
    (`2026-12-27-143105`), the files numbered in their order (`01-seite.jpg`, `02-<name>.pdf`). A
    new topic's folder is its title, made unique ("Brüche (2)") and without slashes.
  - **Gemini** (`src/ai/GeminiGenerator.ts`, `prompt.ts`): `generateContent` of the configured
    model with the key in the `x-goog-api-key` header; the German prompt (ages 10–13, only what the
    material says, the mix of types and difficulties, one-line explanations, the source as "Seite
    n" or "PDF n, Seite m"), each file inline after its label, and a response schema. Gemini's
    schemas have no unions, so every question is one flat object (`answerIndex` for `mc`,
    `answerBool` for `tf`), mapped to the model and validated (D-13); repeated prompts are dropped.
  - **Large uploads** go in parts of at most 14 MB of files (base64 makes them about 19 MB, under
    Gemini's 20 MB per request), one after the other; the 30 questions are shared out by size, and
    each part is told the questions made before (`batches.ts`).
  - **Retries:** a server error or a lost connection is tried again after 2, 5 and 10 s; a 429
    that says how long to wait (the per-minute limit) is waited out up to twice (at most a minute
    each, shown as "Neuer Versuch in n Sekunden"); a 429 without that (the day's quota) ends at
    once; an answer without valid questions is asked for once more.
  - **Messages** (`de.upload.error`): no key, a refused key, the quota, no network, Gemini
    overloaded, a file too large, nothing usable in the answer, anything else.
  - **Failing safely:** the key and the network are checked before anything is saved. Once the
    material is saved, a failure keeps it: the upload stays in `topic.json`'s `pending` list until
    its questions are saved, and the topic shows "Hier fehlen noch Fragen – Fragen jetzt erzeugen"
    (on the home screen's "Heute" and in the parent area), which makes them from the saved
    material. A failed save removes what it left (a new topic entirely).
  - **Result:** the questions are appended to `questions.json` and the topic gets `todayAt`, so
    it is "Heute", also when material was added to an older topic. Progress is shown as a bar
    with the step ("Lernstoff wird gespeichert (2 von 4)", "Gemini liest den Lernstoff …", "Die
    Fragen werden gespeichert …"), creeping on while Gemini works.
  - **Without Gemini:** demo mode and the simulated Google use `FakeGenerator` (practice
    questions after about 2.5 s); the photo scaling and saving are real. The simulated Google's
    panel has a tick that makes generating fail as with a used-up quota.
  - **The model:** `gemini-flash-latest`, Google's alias for its newest Flash model
    (`VITE_GEMINI_MODEL` overrides it). Google retires models (`gemini-2.5-flash` answered 404 in
    the owner's first test): on a 404 the app lists the models the key may use and takes the best
    Flash one (`pickFlashModel`). The error screen has "Technische Details" with Gemini's own
    reason, for a parent to pass on.
  - **Tested** by the owner on 2026-12-28 with the child's account and real Gemini: photos of
    textbook pages gave about 30 good questions.
- **D-28: The repository is public on GitHub, with commits under GitHub's private address**
  (owner, 2026-12-28). The repository is <https://github.com/lsiroki/study-quiz>, public so that
  Pages stays free (D-1), and the app lives at <https://lsiroki.github.io/study-quiz/>. Before the
  first push the history was rewritten so that every commit carries GitHub's noreply address
  (`7978614+lsiroki@users.noreply.github.com`) instead of the owner's private email; the local
  repository's `user.email` is set to it, so new commits use it too. With `origin` on GitHub,
  Obeya lands approved cards as pull requests, and each merge to `main` deploys (D-12).

- **D-28: Top-up** (W9; `src/upload/topUp.ts`, `src/quiz/duplicates.ts`).
  - **When:** `needsTopUp` (D-17), with the week counted from the later of the child's first quiz
    on the topic and the day its newest questions were added (a top-up, more material), so a
    topic is not topped up again before its new questions had their week. A topic still waiting
    for an upload's questions (`pending`) is left to that.
  - **Where it runs:** on the child's device, in the background: whenever the child's home screen
    shows, and when the device comes online or the app back to the foreground. One run at a time
    (per store, and across tabs with the Web Locks API), the topics one after the other, "Heute"
    first. Offline or without a key it does nothing. Once done, the home screen loads the topics
    again and says "30 neue Fragen zu „…“ sind da!" until the child puts it away or starts a quiz.
  - **On demand:** "Neue Fragen erzeugen" on each topic in the parent area under "Themen" (with
    questions and nothing pending), whenever the parent wants, with the upload's progress screen.
  - **What Gemini gets:** all of the topic's saved material (oldest upload first, in parts when
    large, D-27), the bank's questions (the newest 120 listed in the prompt) and, for a top-up, the
    request to ask what those leave out or ask it another way (another type, the other way round,
    a connection instead of a fact). It asks for 30; the new questions carry `upload`
    `topup-<time>` and do not make the topic "Heute".
  - **Duplicate check** on every result, uploads included, before it is appended (and between the
    parts of a large request): a question is dropped when its prompt is the same as one in the
    bank or made just before (`normalizeText`), or, when both name the same numbers, when they
    match or order the same items, share at least 75 % of their words, or share half of them and
    have the same correct answer. Words count by their first six letters, without small words
    (articles, "ist", "nicht", question words). Different numbers always mean different
    questions. A result that is all repeats fails as `invalid-response`.
  - **Quiet retry:** a failure says nothing to the child. It pauses the automatic top-up on this
    device (`localStorage`, per account), the quota for 2 hours (Google's free daily quota comes
    back at midnight Pacific time, and a refused request costs nothing), Gemini overloaded or
    another error for 1, a refused key or an answer without new questions for 6, a file too large
    for 24, no network for 15 minutes; a topic without saved material is skipped. The parent
    area's "Themen" shows the pause and its reason; "Neue Fragen erzeugen" ignores it and ends it when it works.
  - **Without Gemini:** the sample topics have a stand-in page as material, so demo mode and the
    simulated Google can top them up with `FakeGenerator`. The simulated Google's panel has
    "Eine Woche vorspulen", which moves every date in the account's files a week back, to see the
    automatic top-up without waiting a week.
- **D-29: The parent checks the generated questions** (owner's card, 2026-12-28;
  `src/ui/parent/QuestionsView.tsx`, `src/quiz/review.ts`, `src/storage/questions.ts`).
  - **Where:** "Fragen ansehen" on each topic in the parent area under "Themen" opens the topic's
    questions in the bank's order, numbered, each with its type, difficulty and source, the correct
    answer (a multiple-choice question with all its choices, the right one marked), the
    explanation, and how the child answered it: "Noch nicht gefragt", or how often asked and right,
    whether right the last time, and "sicher gelernt" once mastered.
  - **Filters:** "Alle", "Mit Fehlern" (answered wrong at least once, the most mistakes first,
    since a question the child keeps missing may be wrong itself), "Immer richtig", "Noch nicht
    gefragt", and "Fehlerhaft" once a question is flagged; each with its count.
  - **Flag** ("Als fehlerhaft markieren"): the question gets `flagged` (when) in `questions.json`
    and stays in the bank, struck through, with "Markierung aufheben" to take it back. A flagged
    question is not asked, and counts neither for mastery, badges and the overview nor for the
    top-up (`askedQuestions`, applied in `loadChildTopics` and the automatic top-up). It still
    counts for the duplicate check, and Gemini's prompt lists the flagged questions on their own
    as mistakes not to repeat, so neither an upload nor a top-up brings them back. The child's
    card on it stays, for when the flag is taken back.
  - **Delete** (after a confirmation) removes the question from `questions.json` for good; the
    children's cards on it stay in their progress files, where nothing counts them. Gemini is not
    told about a deleted question, so a later top-up may ask it again; flagging is the way to keep
    a wrong question from coming back.
  - The parent area's "Themen" counts a topic's questions with the flagged ones ("30 Fragen · 2
    fehlerhaft").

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

- `src/auth/`: Google sign-in (Google Identity Services token client) with the `drive.file`
  scope, token refresh, the signed-in account's e-mail (D-25).
- `src/storage/`: a `Store` interface (read/write JSON, list topics, upload and list material
  files) with `DriveStore` and `MemoryStore` (development, tests, demos), plus an IndexedDB cache
  in front of either.
- `src/ai/`: a `QuestionGenerator` interface with `GeminiGenerator` (prompt, JSON schema,
  retries, friendly errors) and `FakeGenerator` (canned German questions, for development).
- `src/quiz/`: pure logic, no I/O, fully unit-tested: question model and validation, answer
  comparison, Leitner boxes, picking the daily 10, mastery, mixed review, when to top up.
- `src/rewards/`: pure logic: stars, streak, badges, reward goal, play time for the game.
- `src/game/`: pure logic of the snake game played as a reward, and its computer player (D-26).
- `src/ui/child/` and `src/ui/parent/`: the screens; `src/ui/i18n/de.ts` holds every visible
  string (German), so no German text is scattered through components.

Which implementations are used is chosen at start-up: with no Google configuration (or with
`?demo` in the URL) the app runs on `MemoryStore` and `FakeGenerator` with sample data, so it can
be developed, tested and shown without any Google account.

### Data in Drive

In each child's own My Drive (D-20):

```
Study Quiz/
  app.json                  the child's profile (name, avatar), parent PIN hash, settings,
                            schema version
  rewards-<childId>.json    the badges earned and the reward goal (D-22)
  settings/gemini-key.json  { "key": "…" }
  <Topic>/
    topic.json              title, created at (the newest topic is "Heute"), when it was made
                            "Heute", uploads still waiting for their questions (D-27)
    material/               the uploaded photos (scaled) and PDFs, one subfolder per upload
    questions.json          the question bank
    progress-<childId>.json that child's Leitner boxes and quiz history with its stars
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

1. **Upload** (the child, or the parent in the parent area on the child's device): pick or take
   photos, or pick PDFs →
   scale photos down in the browser (long side ≤ 2000 px, JPEG) → save them to
   `<Topic>/material/<upload>/` → send them to Gemini → about 30 questions as JSON → validate →
   save as `questions.json` (appended to on a later upload to the same topic).
2. **Daily quiz** (child): load `questions.json` and that child's progress file (from the cache,
   then refreshed from Drive) → pick a round of up to 10 → grade answers locally → update Leitner
   boxes, stars and streak → write the progress file back to Drive (queued while offline).
3. **Top-up:** once the child's week on a topic is over and fewer than about 15 of its questions
   are unmastered for that child →
   Gemini gets the material plus the existing questions → about 30 new questions, checked for
   repeats, are appended. This runs on the child's device in the background, with the key from the
   child's folder (D-28).

### Accounts

- The child signs in with their own Google account; on the first sign-in the app creates
  `Study Quiz/` and `app.json` in that child's Drive, and the parent sets the PIN, the child's name
  and avatar, and the Gemini key in the parent area.
- On another device of the same child, the app finds `Study Quiz/` by name after the sign-in.
- Nothing is shared between accounts; each child's app shows only that child's topics and
  progress, and the parent area shows only that child's results (D-20).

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

- **Upload:** the child's home screen and the parent area have "Neues Thema" and "Material
  hinzufügen" (D-27). Photos come from the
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
- **Roles:** the parent area, on the child's device and in the child's account, is behind a
  4-digit PIN (a guard against curious children, not security). It holds upload, topics, the API
  key, rewards, and an overview of that child's results.

## Out of scope for the first version

- free-text answers graded by AI
- reading questions aloud
- Word and Google Docs files as material
- sharing with other families (variant B)
- an overview of all children in one place (each child's results are seen on their device, D-20)

## Risks

- **Drive scope across accounts** was the main technical risk of the first plan (a child's
  `drive.file` sign-in may not read files the parent's sign-in made). D-20 removes it: each
  child's data stays in that child's own Drive, and the full `drive` scope is ruled out.
- **Sign-in again after a week.** Google gives apps in Testing mode grants that expire after about
  seven days, for every scope beyond name, e-mail and profile. If that makes the child sign in
  again every week, the fix to look at is publishing the OAuth app ("In production"), which for
  the non-sensitive `drive.file` scope alone may not need Google's verification; W1 checks
  whether it happens (the check is due on 2027-01-03, D-24), and changing the publishing status
  is the owner's decision.
- **Children's accounts under Family Link.** Children below the age for an own Google account
  (16 in Germany) have supervised accounts, which may need the parent's approval in Family Link
  to sign in to a third-party app, or may be refused some permissions. The spike settled it
  (D-24): a supervised child's account signs in once the parent has approved Study Quiz in
  Family Link.
- **Storage in the child's Drive.** A free Google account has 15 GB shared with Gmail and Photos;
  scaled photos (long side ≤ 2000 px) keep a topic at a few MB.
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

- [x] **W1:** Drive-scope spike and Google setup guide. `docs/setup.md` with the owner's steps: a Google Cloud project without billing, the OAuth consent screen in Testing mode with the children's accounts as test users, a web OAuth client ID with `http://localhost:5173` and the Pages address as JavaScript origins, enabling the Drive API, and a Gemini key from Google AI Studio in the same billing-free project. A minimal spike page (`spike/`, outside the app) that signs in with `drive.file` (D-20), creates a folder with files in the signed-in child's Drive the way the app lays them out, lists, reads and changes them, finds the folder by name as a new device would, and a week later asks for a new token without a prompt. The owner runs it with a real child's account; the result (whether a Family Link account may sign in, whether Testing mode asks for sign-in again after a week) goes into this plan. Done (D-24); the week check is due on 2027-01-03, on a card of its own.
- [x] **W2:** App skeleton, PWA and Pages deploy. Vite + TypeScript + React app with the code layout above, the `Store`, `QuestionGenerator` and auth interfaces with `MemoryStore` and `FakeGenerator`, sample data (two children, three topics with German questions), the German string file, a responsive empty home screen, the web app manifest and icons, a service worker caching the app shell (opens offline), Vitest, lint and typecheck, a GitHub Action deploying `main` to GitHub Pages (base path set for the repository's Pages address), and `.obeya/settings.json` filled in with setup, checks and how to run the app.
- [x] **W3:** Quiz engine. Pure logic in `src/quiz/` with unit tests: the question model and its validation (drops broken questions), answer comparison for every type (fill-in: case, ae/oe/ue/ss, spaces, end punctuation; matching and ordering), Leitner boxes and their intervals, picking the daily 10 (due first, then new, mixed difficulty; changed by D-19 to up to 3 rounds a day of 10), mastery per topic and child, mixed review across topics, and the top-up threshold (fewer than about 15 unmastered).
- [x] **W4:** Child screens. On the sample data: profile picker (demo mode only; on Google the signed-in account is the child, D-20), home with "Heute" (the newest topic) and "Quiz starten (10 Fragen)", the day's rounds (up to 3, D-19: "Runde 2 von 3", and "Für heute geschafft" once a round has nothing left), the topic list with mastery bars and "Gemischte Wiederholung", the quiz screen for every question type (touch-friendly, also drag or tap for matching and ordering), feedback after each answer with the correct answer and the explanation, and the result screen; progress saved through the `Store`.
- [x] **W5:** Rewards. Pure logic in `src/rewards/` with unit tests (stars by score, daily streak, badges: first perfect quiz, topic mastered, 7-day streak, 100 stars; reward goal progress) and the UI: stars and streak in the header, stars and new badges on the result screen, a badge shelf, the reward goal's progress bar and a celebration when it is reached.
- [x] **W6:** Parent area. Behind a 4-digit PIN (set on first use, stored as a hash in `app.json`): the child's profile (name, avatar), the child's reward goal with "eingelöst" (redeemed) and the next goal, an overview of the child's results per topic (mastery, recent quizzes, streak), topic management (rename, delete, which is "Heute"), and the Gemini key field with the one-line note about free-tier training. All on `MemoryStore`.
- [x] **W7:** Google sign-in and Drive storage. `auth/` with Google Identity Services (token client, refresh before expiry, sign-out) using the `drive.file` scope (D-20); `DriveStore` implementing `Store` in the signed-in child's Drive (creating `Study Quiz/` on the child's first sign-in, finding it by name on another device, `app.json`, topics, material, questions, progress files); the IndexedDB cache (read from cache, refresh from Drive, queue writes while offline, last write wins); the Gemini key read from and written to `settings/gemini-key.json` with a `localStorage` copy. Tested end to end with a child's account. Done (D-25); tested end to end by the owner on 2026-12-27.
- [x] **W8:** Upload and question generation. "Neues Thema" and "Material hinzufügen" (for the child, and in the parent area): camera capture and file picking, several pages at once, PDFs; scaling photos in the browser (long side ≤ 2000 px, JPEG); saving to `<Topic>/material/<upload>/`; `GeminiGenerator` with the German prompt for ages 10–13, the JSON schema, validation, splitting large uploads, retries, and friendly German messages for a missing key, a 429 or no network; about 30 questions saved to `questions.json`; progress shown while it works; the new topic becomes "Heute". Done (D-27); tested with real Gemini by the owner on 2026-12-28.
- [x] **W9:** Top-up. Automatic top-up when a child's week on a topic is over and fewer than about 15 of its questions are unmastered (`needsTopUp`) (run in the background on that child's device, once at a time), "Neue Fragen erzeugen" in the parent area, the existing questions passed to Gemini so the new ones do not repeat them, a duplicate check on the result before about 30 questions are appended, and a quiet retry later when the quota is used up. Done (D-28); not yet tried with real Gemini.
- [ ] **W10:** Family rollout and question quality. The owner's setup done end to end following `docs/setup.md` (fixing the guide where it falls short), the app installed on the children's devices, real material uploaded, the generated questions reviewed with the owner (correct, German, age-appropriate, only from the material, a good mix of types and difficulty) and the prompt tuned until they are; `docs/setup.md` finished with everyday use (setting up a new child's account and device, changing the key, what to do on a 429 or an expired sign-in).
- [x] **W11:** Snake as a reward (D-26). After each quiz with stars, a snake game against the computer for 1 minute per star, on top of the stars: the game logic and the computer player in `src/game/` with unit tests, the play time in `src/rewards/`, "Snake spielen" on the result screen and the game screen (keys, swipes, on-screen buttons, pause, stop).
- [x] **W12:** Checking the generated questions (D-29). "Fragen ansehen" on each topic in the parent area under "Themen": every question of the topic with its correct answer, explanation, type, difficulty and source, and how the child answered it, filtered by "Mit Fehlern", "Immer richtig", "Noch nicht gefragt" and "Fehlerhaft"; "Als fehlerhaft markieren" (no longer asked, not counted, listed to Gemini as a mistake not to repeat, can be taken back) and "Löschen" (after a confirmation). The pure logic in `src/quiz/review.ts` and the bank changes in `src/storage/questions.ts`, with unit tests.
