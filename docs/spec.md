# Selida Notes: spec

Status: early planning. Written from a design conversation; update it as decisions change.

## Problem

In lectures, typing notes is slow, and diagrams from the slides have to be screenshotted or copy-pasted into the notes by hand. The slides already contain most of what needs recording. The app should get slide content into the notes automatically, so typing is only for what the professor says beyond the slides.

## User

A university student who takes notes live during lectures on a Windows laptop, working from PDF slide decks. The first user is the author. It is also intended as an open-source project.

## Goals

- Import a PDF deck and get a notes page with every slide already in it (slide image plus extracted text).
- Live lecture use: keyboard-first, never loses a keystroke, never blocks typing on a slow render.
- Snip a region of a slide (diagram, graph, code) into the notes as an image, linked back to its slide.
- Selectable slide text that can be dropped into notes as a quote.
- Notes survive the app: plain Markdown files a person can open in Obsidian or diff in git.
- Search across a whole course, not just one deck.

## Non-goals for now

- Mac and Linux support (planned for much later; Windows first).
- A web app or any server. Everything is local.
- Audio recording and transcription (possible later).
- Review or flashcard mode (possible later).
- Re-matching notes when a professor uploads a revised deck (planned, not in the first slice).

## Decisions

| Topic         | Status   | Decision                                                                                                                                                        |
| ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Decided  | Selida Notes ("selida" is Greek for "page"). Repo name `selida-notes`. Availability on GitHub, npm and domains still to be checked.                             |
| Platform      | Decided  | Windows only at first.                                                                                                                                          |
| Kind of app   | Decided  | Desktop app, Notion-like, not a web app.                                                                                                                        |
| Built with    | Decided  | Coding agents (Claude Code) write most of the code; the author reviews.                                                                                         |
| Desktop shell | Decided  | Electron. Tauri was a real option for Windows-only, but Electron makes later Mac and Linux support easier.                                                      |
| UI            | Proposed | TypeScript, React, Vite.                                                                                                                                        |
| Editor        | Decided  | TipTap (ProseMirror-based). Check licenses of the specific packages/add-ons used, since some may not be permissive. Needs a custom "slide" block.               |
| PDF and math  | Proposed | PDF.js and KaTeX.                                                                                                                                               |
| Storage       | Proposed | Markdown files plus an assets folder per course as the source of truth; SQLite full-text index on top, rebuildable. One Markdown file per deck (not per slide). |
| License       | Decided  | MIT.                                                                                                                                                            |

## First slice

Goal: something usable in a real lecture, and small enough to finish.

1. Import a PDF deck into a course folder. **Done.**
2. Show the slides beside the editor. **Done.**
3. The notes page has one section per slide, pre-filled with the slide image and its extracted text. **Done.**
4. Advancing the slide moves the cursor to that slide's section. **Done.**
5. Snip a region of the slide into the notes as an image block. **Done.**
6. Autosave, safe against crashes and Windows file locking. **Done** (debounced writes plus a flush on window close; atomic temp-file-plus-rename with retries for Windows locking). Not yet hardened against a true process crash mid-keystroke - only against a normal close.

Done means: the author can open a real lecture deck, take notes through a lecture, close the app, reopen it, and lose nothing. Verified with e2e tests against real lecture decks (see `e2e/`), including a close-and-reopen test and a test that closes immediately after typing to prove the close-time flush (not just the debounce) is what saves the text.

Known gaps left for a later slice: no way to import a second deck once one is open (only the single last-opened deck is remembered); no course/deck browser; rich text formatting (bold, lists, etc.) is intentionally disabled since the notes format doesn't persist it yet.

## Notes format

Settled for slice 1 and implemented in `src/notes-format/` (parse, serialize, fingerprint, file name sanitization, with unit tests). Full schema: `docs/notes-format.md`.

## Risks and notes

- Windows filesystem: case-insensitive paths, forbidden characters in file names, briefly locked files. Autosave uses temp file plus rename with retries.
- Slide revisions: page numbers are not stable identifiers, so keep the text fingerprint from the start.
- Editor lock-in: building on a ProseMirror-based editor keeps options open, but a custom slide block is the main technical risk. Prototype it early.
- Electron is heavy on RAM and download size. Accepted as a trade-off.
- Unsigned Windows installers trigger SmartScreen warnings. Ignore for personal builds; decide on signing before a public release.

## Later ideas

- Audio recording with timestamps tied to notes, local transcription to fill gaps.
- Review mode: flip through annotated or starred slides.
- Re-matching notes to a revised deck.
- Pen and touch input for handwriting on slides.
- Mac and Linux builds.

## Open questions

None outstanding for slice 1. Revisit later: re-matching notes to a revised deck, Mac/Linux support, audio/transcription and review mode (see "Later ideas").
