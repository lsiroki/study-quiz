# Study Quiz: notes for coding agents

A study app for children aged about 10–13: material uploaded by topic, quizzes generated from it
by Gemini, spaced repetition and rewards. A static PWA on GitHub Pages; all data in the parent's
Google Drive folder; no server of our own.

- The plan is `docs/plan/study-quiz-v1.md`: read its Decisions, Architecture and "Rules for every
  workstream" before starting a workstream, and tick the workstream (`- [x]`) in the same change
  that completes it. Record new decisions there (D-n) rather than only in code.
- Language: everything the user sees (UI, quizzes, the AI prompt and its output) is German.
  Code, identifiers, comments, docs, plan docs and commit messages are English. Every visible
  string lives in `src/ui/i18n/de.ts`, never inline in components.
- Keep the layers behind their interfaces: `Store` (`DriveStore`, `MemoryStore`),
  `QuestionGenerator` (`GeminiGenerator`, `FakeGenerator`) and auth. UI never calls Google APIs
  directly. `src/quiz/` and `src/rewards/` are pure logic without I/O, covered by unit tests.
- Tests and demos must never need a real Google account or Gemini key: use `MemoryStore`,
  `FakeGenerator` and the sample data.
- Nothing secret goes into the repository: the OAuth client ID is public by nature, the Gemini
  key lives only in the Drive folder and the browser's `localStorage`.
- Hosting and AI must stay free: no paid services, no billing account; changes that would need
  one are a decision for the owner.
- When a workstream adds or changes how to install, check or run the app, update
  `.obeya/settings.json` (`setup`, `checks`, `app.run`, `app.stop`) and `README.md` with it.
  Owner-facing setup steps (Google Cloud, OAuth, test users, Gemini key) go in `docs/setup.md`.
- Approved cards land on `main` locally and are pushed to GitHub right after each landing; no
  pull requests.
