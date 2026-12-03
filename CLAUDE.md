# Selida Notes

Open-source Windows desktop app for taking notes during lectures. It turns a PDF slide deck into a Notion-style notes page, so the slides do most of the work and the student only types what the professor says out loud.

Read `docs/spec.md` before doing anything. It holds the goals, the decisions made so far, and the open questions. Do not treat anything marked "open" as settled.

## Working agreement

- Build in thin slices. One slice per session, one branch per slice. The current slice is defined in `docs/spec.md`.
- For any change touching more than one file, propose a plan first and wait for approval before writing code.
- Do not add features outside the current slice, even if they look easy.
- Ask before choosing between options the spec marks as open.
- Every slice needs a way to verify it: unit tests for the notes format, Playwright tests that launch the app for UI behaviour. Say what you ran and what passed. Do not claim something works without running it.
- Never lose user text. Autosave must write to a temp file and rename, with retries, because Windows can lock files briefly (antivirus, OneDrive).
- Sanitize slide titles and course names before using them in file names (Windows forbids characters like `: ? * " < > | /`).

## Stack

- Electron, TypeScript, React, Vite (electron-vite), developed natively on Windows (not WSL)
- PDF.js for slide rendering and text extraction, KaTeX for math
- Block editor built on ProseMirror via TipTap
- Notes stored as plain Markdown files plus an assets folder per course; search scans those files directly, with no separate index to keep in sync (see "Search" in `docs/spec.md`)

## Conventions

- TypeScript strict mode. No `any` without a comment explaining why.
- Keep the notes-format code in its own module with no UI or Electron imports, so it is easy to test and reuse.
- Prefer small, permissively licensed dependencies (MIT, Apache 2.0). Flag any other license before adding it.
- Commit messages: short imperative summary, one logical change per commit.

## Commands

- Install: `npm install`
- Dev (hot reload): `npm run dev`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Format: `npm run format`
- Build: `npm run build`
- Windows installer: `npm run build:win`
- E2E (Playwright, launches the real app): `npm run e2e`
- Unit tests (Vitest): `npm run test`
- README screenshots (regenerates docs/images/ from the running app): `npm run screenshots`
