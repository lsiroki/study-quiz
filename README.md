# Study Quiz

A study app for children aged about 10–13 (German UI): a parent or the child uploads study
material by topic, the app has Gemini make quizzes from it, repeats missed questions with spaced
repetition and rewards good results with stars, streaks and badges. It runs entirely in the
browser, is hosted on GitHub Pages and keeps its data in a Google Drive folder.

The plan is [docs/plan/study-quiz-v1.md](docs/plan/study-quiz-v1.md). What is built so far: the
app skeleton (W2) — the layers behind their interfaces, demo mode with sample data, and the PWA
(installable, opens offline); the quiz engine (W3); and the child screens (W4) — profile picker,
home with the day's rounds, topic list, mixed review, the quiz for every question type, feedback
and the result, with progress saved through the `Store`; and the rewards (W5) — stars per quiz,
the daily streak, badges and the reward goal with its celebration; and the snake game (W11), a
minute of snake against the computer per star after each quiz.

The Google side (a Cloud project without billing, sign-in in Testing mode, the Drive API, the
Gemini key) is set up by the owner as [docs/setup.md](docs/setup.md) describes. `spike/` is the
Drive spike, a static page outside the app that checks sign-in and Drive access with a child's
account: `python3 -m http.server 5173 --bind 127.0.0.1 --directory spike`, then
<http://localhost:5173/> (or <http://localhost:5173/?demo> with a simulated Google).

## Develop

Needs Node.js 22 or newer.

```bash
npm ci                 # install
npm run dev            # dev server with hot reload on http://localhost:5173
npm run lint           # ESLint
npm run typecheck      # TypeScript
npm test               # Vitest
npm run build          # production build in dist/ (with the service worker)
npm run preview        # serve dist/ to try the PWA, offline included
```

`node scripts/app.mjs start [dev|preview]` starts either in the background on a free port and
prints its address (also in `.app/url`); `node scripts/app.mjs stop` stops it.

Without a Google configuration the app runs in **demo mode**: `MemoryStore`, `FakeGenerator`
and the sample data in `src/sample/` (two children, three topics with German questions), no
Google account needed. Mia starts fresh; Ben comes with a past week played (24 stars, a six-day
streak, two badges, his goal "25 ⭐ = Kinoabend" one star short), so one good quiz shows the
seven-day badge and the celebration. `?demo` in the URL forces it. Demo data resets on every reload.

**With Google:** put the OAuth client ID (see `docs/setup.md`, step 4) into `.env.local`, which
git ignores:

```bash
echo 'VITE_GOOGLE_CLIENT_ID=…apps.googleusercontent.com' > .env.local
npm run dev            # must be http://localhost:5173 exactly: it is the registered origin
```

The app then asks for the child's Google sign-in and keeps everything in `Study Quiz/` in that
child's Drive, behind an IndexedDB cache that also works offline.

**Simulated Google:** `http://localhost:5173/?google=fake` (development server only) runs the same
sign-in, Drive and cache code against a simulated Google: an account picker (Mia, Ben) and a Drive
per account kept in the browser's `localStorage`. The panel at the bottom lists the files in that
Drive and adds the sample topics. Uploads work there too: the photos are saved to the simulated
Drive and the questions come from `FakeGenerator`, not Gemini; the panel's tick "Gemini-Kontingent
aufgebraucht" makes it fail as Gemini does when its free quota is used up (a large upload no longer fits into
`localStorage`, so it lasts only until the next reload). "Eine Woche vorspulen" moves every date in
the account's files a week back, as if a week had passed: play a round of a sample topic, press it,
and the home screen tops the topic up by itself (W9). Clear the site's data in the browser to start
over.

## Code layout

- `src/auth/` — the `Auth` interface, `GoogleAuth` (Google Identity Services) and `DemoAuth`
- `src/storage/` — the `Store` interface, `MemoryStore`, `drive/DriveStore` (with the simulated
  `FakeDrive`), `cache/CachedStore` (IndexedDB, offline queue), the Drive file schemas (`files.ts`)
- `src/dev/` — the simulated Google of the development server (`?google=fake`)
- `src/ai/` — the `QuestionGenerator` interface, `GeminiGenerator` (the German prompt and JSON
  schema in `prompt.ts`, splitting large uploads in `batches.ts`) and `FakeGenerator`
- `src/upload/` — an upload from picked files to saved questions: scaling photos (`images.ts`),
  checking and naming the files (`material.ts`), saving and generating (`upload.ts`)
- `src/quiz/`, `src/rewards/`, `src/game/` — pure logic without I/O, unit-tested
- `src/ui/` — the screens (`child/`, `parent/`); every visible string in `src/ui/i18n/de.ts`
- `src/services.ts` — picks the implementations at start-up; `src/config.ts` — config values
- `public/icons/` — app icons; `scripts/render-icons.sh` renders the PNGs from the SVGs

## Deploy

The repository is <https://github.com/lsiroki/study-quiz> (public, D-28), and the app lives at
**<https://lsiroki.github.io/study-quiz/>**. `.github/workflows/deploy.yml` checks every push and
pull request, and deploys `main` to GitHub Pages at `https://<owner>.github.io/<repository>/`
(the base path is set from the repository's name). Its one-time setup on GitHub, done for this
repository, would be the same for a copy:

1. Push the repository to GitHub as a **public** repository (Pages is free only for public ones;
   the repository holds no secrets).
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Push to `main` (or run the workflow by hand under Actions): the address appears in the run's
   `deploy` job and under Settings → Pages.

Commits carry GitHub's noreply address, not a private email: the local repository's
`git config user.email` is `7978614+lsiroki@users.noreply.github.com`.

Later, once the Google setup exists (see `docs/setup.md`), the OAuth client ID goes into the
repository's Actions variable `GOOGLE_CLIENT_ID` (Settings → Secrets and variables → Actions →
Variables); it is public by nature, so it is a variable, not a secret.
