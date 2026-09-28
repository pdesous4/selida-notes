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

1. Import a PDF deck into a course folder.
2. Show the slides beside the editor.
3. The notes page has one section per slide, pre-filled with the slide image and its extracted text.
4. Advancing the slide moves the cursor to that slide's section.
5. Snip a region of the slide into the notes as an image block.
6. Autosave, safe against crashes and Windows file locking.

Done means: the author can open a real lecture deck, take notes through a lecture, close the app, reopen it, and lose nothing.

## Notes format (sketch, to be settled in slice 1)

Each course is a folder. Each deck gets a Markdown file, with images in an `assets` folder. Every slide section carries a small machine-readable link back to its slide, including a short text fingerprint so sections can be re-matched if a revised deck is imported later.

```markdown
<!-- slide: deck="week03.pdf" page=5 fp="a1b2c3" -->

## Slide 5

![slide 5](assets/week03-005.png)

> Text extracted from the slide, as a quote block.

My own notes about what the professor said.
```

The exact syntax is a draft. Version it (`selida: 1` in front matter) and document it as a schema in the repo, since other tools may want to read it.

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
