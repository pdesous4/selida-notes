# Selida Notes

[![CI](https://github.com/pdesous4/selida-notes/actions/workflows/ci.yml/badge.svg)](https://github.com/pdesous4/selida-notes/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A Windows desktop app for taking notes during lectures. Import the slide deck (PDF or PowerPoint) and you get a notes page with a section for every slide, the slides beside it, and a cursor that follows along. The slides already say most of what matters, so you only type what the professor adds out loud.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png">
  <img alt="Selida Notes: the current slide on the left, notes for each slide on the right" src="docs/images/editor-light.png">
</picture>

## Features

**Taking notes**

- **Slides beside your notes.** One notes section per slide; the slide viewer follows whichever section your cursor is in, and Alt+←/→ moves both. Jump anywhere with the slide outline.
- **Two ways to start.** _Continuous_ notes start empty and you snip in what you need; _slide by slide_ puts every slide's image in your notes, ready to annotate.
- **Snip, paste or drop images.** Drag a box over part of a slide (a diagram, a graph, some code) to put it in your notes, add the whole slide with **Full slide** (Alt+F), paste a screenshot, or drop in a photo of the whiteboard. Large photos are scaled down automatically.
- **Real formatting, typed the Markdown way.** Headings, lists, task lists, tables, code, highlights, and a `/` menu for everything else. Spell checking with right-click suggestions.
- **Math like Notion.** Inline and block equations rendered with KaTeX, edited in a popover with a live preview and LaTeX command suggestions.

  ![Equation editor with LaTeX suggestions](docs/images/math-suggestions.png)

- **Find in the deck.** Ctrl+F searches the open deck's notes and steps through every match without leaving the lecture.
- **Keyboard first.** Shortcuts for slides, snipping, adding a whole slide, starring, the slide panel, saving and find, all rebindable in a plain `keybindings.json`.

**Your library**

- **Search and review across every course.** Search your notes and the slides' text across the whole library; star slides and flip through them later.

  ![The Home screen: search, import, starred slides, and your courses](docs/images/home.png)

- **Fast import.** Drop a PDF or PowerPoint file onto the window, or pick one. PowerPoint files are converted with Microsoft PowerPoint or, failing that, LibreOffice (whichever you have installed; neither is bundled). Converting with PowerPoint skips Office's Protected View, so for a file you don't trust, save it as PDF yourself first (see [SECURITY.md](SECURITY.md)).
- **Revised decks.** When a professor re-uploads updated slides, notes are carried over by matching slide content, not page numbers. Notes that no longer match anything are kept, never deleted.
- **Plain files you own.** Notes are ordinary Markdown with a folder of images per course, readable in Obsidian or diffable in git. Open any course or deck in Explorer, or export a deck or a whole course to one Markdown file.

**Comfort and safety**

- **Never loses a keystroke.** Atomic writes with retries (Windows briefly locks files for antivirus and OneDrive), a short-interval crash-recovery snapshot, and automatic restart after a crash.
- **Light, dark, or match Windows**, and Ctrl+Plus/Minus to zoom the whole app. Both are remembered.
- **Stays current without surprises.** A notice on Home when a new release is out; nothing installs itself.

## How notes are stored

A course is a folder; each deck is one Markdown file. Every slide section carries a small comment with its page and a fingerprint of its text, which is what lets notes follow a slide when a revised deck is imported:

```markdown
<!-- slide: page=6 fp="9c1e04d2" -->

## Slide 6

Each call splits the array in half: $T(n) = 2T(n/2) + n$
```

The full format is documented in [docs/notes-format.md](docs/notes-format.md).

## Tech stack

Electron, React, TypeScript (strict), and Vite via electron-vite. PDF.js renders slides and extracts their text; the editor is TipTap (ProseMirror) with custom nodes for slide sections; math uses KaTeX. Tests use Vitest and Playwright.

## Project structure

```
src/
  main/          Electron main process: file I/O (atomic writes), IPC, search, crash handling
  preload/       The narrow API the renderer is allowed to call
  renderer/      React UI: screens, the TipTap editor and its extensions
  notes-format/  Parse/serialize the notes Markdown; no UI or Electron imports, unit tested
  shared/        Types and helpers used by both processes
e2e/             Playwright tests that launch the real app
scripts/         Regenerates the README screenshots
docs/            Spec, design decisions, and the notes file format
```

## Installing

Download `selida-notes-<version>-setup.exe` from the [latest release](https://github.com/pdesous4/selida-notes/releases/latest) and run it. Windows 10 or 11 is required.

The installer isn't code-signed yet, so Windows SmartScreen will say "Windows protected your PC". Choose **More info**, then **Run anyway**. You only need to do this once per version.

Once installed, the app checks for a newer release at most once a day and, if there is one, shows a notice on the Home screen with a link to download it. Nothing is downloaded or installed automatically.

## Development

Requires Node.js 22+ on Windows.

```bash
npm install
npm run dev          # run with hot reload
npm run lint         # ESLint
npm run typecheck    # TypeScript, all three projects
npm run test         # unit tests (Vitest)
npm run e2e          # builds, then end-to-end tests that launch the app (Playwright)
npm run build:win    # Windows installer
npm run screenshots  # regenerates the README screenshots in docs/images/
```

The end-to-end tests generate their own small slide decks (`e2e/fixtures.ts`), so they need no PDFs of your own. Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).

### Releasing

1. Bump `version` in `package.json` (e.g. to `0.2.0`), commit, and merge to `main`.
2. Tag that commit with the same version and push the tag:
   ```bash
   git tag v0.2.0
   git push origin v0.2.0
   ```
3. The [Release workflow](.github/workflows/release.yml) checks that the tag matches `package.json`, runs every check, builds the installer, and publishes a GitHub Release with it attached. Installed copies see the new version on their next daily check.

## Design docs

[docs/spec.md](docs/spec.md) records the goals, each decision as it was made, and the bugs found along the way. The app was built in thin, separately tested slices, listed in its backlog section.

## Security

Found a security problem? Please report it privately, as described in [SECURITY.md](SECURITY.md), rather than in a public issue.

## License

[MIT](LICENSE)
