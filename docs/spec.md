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
- Real formatting in notes - bold, lists, tables, math, highlights - not just plain text.
- Notes survive the app: plain Markdown files a person can open in Obsidian or diff in git.
- Search across a whole course, not just one deck. **Done** - search actually covers the whole library (every course), a superset of the original goal; see "Search" below.

## Non-goals for now

- Mac and Linux support (planned for much later; Windows first).
- A web app or any server. Everything is local.
- Audio recording and transcription (possible later).
- Review or flashcard mode (possible later).
- Re-matching notes when a professor uploads a revised deck (planned, not in the first slice).

## Decisions

| Topic         | Status   | Decision                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Decided  | Selida Notes ("selida" is Greek for "page"). Repo name `selida-notes`. Availability on GitHub, npm and domains still to be checked.                                                                                                                                                                                                                                                             |
| Platform      | Decided  | Windows only at first.                                                                                                                                                                                                                                                                                                                                                                          |
| Kind of app   | Decided  | Desktop app, Notion-like, not a web app.                                                                                                                                                                                                                                                                                                                                                        |
| Built with    | Decided  | Coding agents (Claude Code) write most of the code; the author reviews.                                                                                                                                                                                                                                                                                                                         |
| Desktop shell | Decided  | Electron. Tauri was a real option for Windows-only, but Electron makes later Mac and Linux support easier.                                                                                                                                                                                                                                                                                      |
| UI            | Proposed | TypeScript, React, Vite.                                                                                                                                                                                                                                                                                                                                                                        |
| Editor        | Decided  | TipTap (ProseMirror-based). Check licenses of the specific packages/add-ons used, since some may not be permissive. Needs a custom "slide" block.                                                                                                                                                                                                                                               |
| PDF and math  | Decided  | PDF.js for slide rendering/extraction; KaTeX for math (via `@tiptap/extension-mathematics`) in the notes editor.                                                                                                                                                                                                                                                                                |
| Storage       | Decided  | Markdown files plus an assets folder per course as the source of truth. One Markdown file per deck (not per slide). Search (below) reads these files directly rather than maintaining a separate index.                                                                                                                                                                                         |
| License       | Decided  | MIT.                                                                                                                                                                                                                                                                                                                                                                                            |
| Capture mode  | Decided  | Chosen per deck at import time. **Continuous** (default): every slide section starts empty; the student snips what they want from a slide into their notes (snip the whole slide to capture it whole). **Slide-by-slide**: every slide section is pre-filled with its image, as originally shipped - the extracted text used to be pre-filled too, but no longer is (see "First slice" item 3). |

## First slice

Goal: something usable in a real lecture, and small enough to finish.

1. Import a PDF deck into a course folder. **Done.**
2. Show the slides beside the editor. **Done**, including a "Hide slides"/"Show slides" toggle (top-left) that lets the notes fill the window; Alt+Arrow slide navigation keeps working while hidden. The split itself is a draggable divider between the two panes (`.pane-resizer` in `App.tsx`), clamped to 20%-75% and remembered in `localStorage` across restarts (a per-viewer preference, not saved-notes data).
3. The notes page has one section per slide. In **continuous mode** (the default), sections start empty and are filled only by snipping from a slide (snip the whole slide to capture it whole). In **slide-by-slide mode**, every section is pre-filled with the slide image. **Done**, revised from the original all-slides-prefilled behavior — see `docs/notes-format.md`. Originally the extracted text was pre-filled too (as a quote under the image); that was removed since it just added clutter the student had to delete or ignore - the image alone is enough to recognize the slide, and all typing is left to the student.
4. Advancing the slide moves the cursor to that slide's section, and the reverse: moving the cursor (typing, clicking) into a different section moves the slide viewer to follow it. **Done.**
5. Snip a region of the slide into the notes as an image block. **Done.**
6. Autosave, safe against crashes and Windows file locking. **Done** (debounced writes plus a flush on window close; atomic temp-file-plus-rename with retries for Windows locking). Not yet hardened against a true process crash mid-keystroke - only against a normal close.

Done means: the author can open a real lecture deck, take notes through a lecture, close the app, reopen it, and lose nothing. Verified with e2e tests against real lecture decks (see `e2e/`), including a close-and-reopen test and a test that closes immediately after typing to prove the close-time flush (not just the debounce) is what saves the text.

## Notes format

Settled for slice 1 and implemented in `src/notes-format/` (parse, serialize, fingerprint, file name sanitization, with unit tests). Full schema: `docs/notes-format.md`.

## Rich text

The notes area supports real formatting, not just plain text: bold/italic/strikethrough, headings, lists (including task checkboxes), blockquotes, code, links, tables, `==highlights==`, and KaTeX math (inline and block). Typing/keyboard shortcuts work the normal Markdown-style way wherever one exists (`**bold**`, `- ` for a list, `Ctrl+B`, ...). For the rest, the interaction is Notion-style rather than a toolbar:

- Selecting text pops up a small floating bubble menu right above the selection (Bold, Italic, Highlight) - `NotesEditor.tsx`, via `@tiptap/react`'s `BubbleMenu`.
- Typing `/` at the start of a block opens a filtered command menu (Heading, Bullet list, Numbered list, Task list, Blockquote, Code block, Table, Math) for block-level inserts that have no natural typing shortcut - `tiptap/slash-command.ts` (built on `@tiptap/suggestion`, the same utility behind TipTap's own Mention extension) and `SlashCommandMenu.tsx`. Table and Math are only reachable this way (or Math's own `$$...$$` input rule); there's no toolbar equivalent anymore.
- Math, specifically, opens a small modal for the LaTeX (`MathPrompt.tsx`) rather than inserting anything itself from the slash menu, since it's the one item that needs free-text input.

It all round-trips through the saved Markdown file (see `docs/notes-format.md`'s "Rich text" section for exactly what's supported and how the conversion works).

A star button in each slide's heading bookmarks it for later review (the slide marker's `bookmarked` flag) - see "Review mode" below for the screen that actually browses starred slides.

Tab inserts an indent at the cursor, like in a word processor, instead of the browser's default of moving focus out of the editor - `tiptap/tab-indent.ts`. Inside a list it still indents the list item first (tries `sinkListItem` itself rather than relying on extension registration order, since TipTap combines every extension's keyboard shortcuts in _reverse_ registration order - see the comment in `tab-indent.ts`), falling back to the indent only when that's not applicable. The indent itself is four non-breaking spaces, not a literal tab or plain spaces - either of those at the start of a line is indented-code-block syntax in Markdown, so it would come back as a code block instead of indented text the next time the file is parsed.

While building this, found and fixed a real data-loss bug: selecting already-typed text, applying a format, then continuing with a native cursor command (End, an arrow key) - an entirely ordinary "format what I just wrote, then keep typing" flow - could silently delete the text that had just been selected and formatted. Root cause not fully pinned down (a ProseMirror/TipTap selection-sync issue, reproducible even via a pure keyboard shortcut with no toolbar involved), but reliably worked around by collapsing the selection immediately after any such command runs (see the `runOnMouseDown` comment in `NotesEditor.tsx`, and the same pattern in `MathPrompt.tsx`). Covered by a regression test in `e2e/rich-text.spec.ts` that reproduces this exact sequence.

## Switching courses and decks

A "Home" button (top-left of the editor screen) flushes the open deck and leaves the editor screen entirely for a full-page `HomeScreen` (`src/renderer/src/HomeScreen.tsx`) listing every course in the library, expandable to the decks already imported into it - click one to open it, or "Import a new deck..." to reuse the ordinary import screen (a "Cancel" button appears there when reached this way, returning to Home without re-reading anything from disk). The app still auto-opens your last deck on launch, same as always - Home is just a way to get to a browse-everything view at any time, not a replacement for that. (An earlier version also had a smaller popup panel for the same purpose, reachable without leaving the editor; dropped as redundant once Home existed - one destination for "switch or import" is easier to reason about than two.)

Reopening a deck - whether that's the app auto-opening your last one on launch, or opening one from Home without restarting - returns to the slide you were last on, not always slide 1. The current slide is part of the same "last opened deck" record already used to reopen on launch (`shared/deck.ts`'s `LastOpenedDeck.page`, written by `main/config.ts`), refreshed by `App.tsx`'s `flushNow` every time you're about to leave a deck (closing the app, going Home, switching decks, starting an import) - the same moments that already flush unsaved notes, so remembering position piggybacks on an existing "about to leave" signal rather than needing its own. Not hardened against a true process crash between those moments (same caveat as autosave - see "Risks and notes"): a crash mid-session can lose the position update from whatever you did since the last flush, even though your notes themselves are protected by the separate autosave debounce.

A course row also has an "Add deck" action, for the common case of adding a new lecture to a course you've already created: it reuses the same import screen, but with the course name field pre-filled and disabled instead of blank, so there's no retyping the exact course name and no risk of a typo silently creating a near-duplicate course folder (`App.tsx`'s `handleShowImport(presetCourse?)`, threaded from `CourseDeckList`'s `onAddDeck` through `HomeScreen`'s `onImportNewDeck`, which also still supports no argument for the general "Import a new deck..." button that starts from a blank course name).

Each course and deck row in `CourseDeckList.tsx` also has Rename and Delete actions:

- **Rename** opens a small text-input modal (`RenamePrompt.tsx`) and calls `library:renameCourse`/`library:renameDeck` (`src/main/library-writer.ts`). Renaming a course moves its whole folder in one `fs.rename`. Renaming a deck only moves its `.md` file - slide images and the archival PDF copy stay under their original name, since asset paths are resolved from the notes file's own `deck:` front matter (see `loadDeck` in `App.tsx`), never from the `.md` file's current name, so nothing else needs to change on disk for a rename to be complete and correct.
- **Delete** asks for confirmation (`ConfirmDeletePrompt.tsx`) and calls `library:deleteCourse`/`library:deleteDeck`, which move things to the OS recycle bin (`shell.trashItem`) rather than deleting outright, so a mistake is still recoverable outside the app. Deleting a deck first reads its front matter to find the _real_ asset-name prefix (in case it was renamed earlier) before removing its notes file, its slide images, and its archival PDF copy - everything else in the course's shared `assets/`/`decks/` folders is left alone.
- Either operation updates the saved "last opened deck" if it was the one affected, so a rename or delete can never leave the next launch trying to reopen something that moved or no longer exists.

Empty and loading states throughout Home are explicit rather than a blank gap on screen: "No courses yet." (the library itself), "No decks in this course yet." (an expanded, empty course), and "No matches." (`SearchResults.tsx`, a query with no hits). Expanding a course distinguishes "fetching this course's decks" from "fetched and genuinely empty" (`decksByCourse[courseName] === undefined` vs. `=== []` in `CourseDeckList.tsx`) and shows "Loading..." for the former - without that distinction, every expand would flash the empty-course message for a moment even on a course that has decks, until the fetch actually resolved. In practice a local file listing resolves near-instantly, so this is mostly invisible on a fast disk, but `e2e/empty-states.spec.ts` exercises it anyway by artificially delaying the IPC handler (the same technique the error-surfacing tests use to simulate something otherwise impractical to trigger for real). The very first screen on launch, before even the library root is known, also now says "Loading..." under the title rather than showing nothing.

The course/deck listing (`CourseDeckList.tsx`) and its data-fetching (`use-course-browser.ts`) refresh only what changed after a rename or delete (`refreshCourses`/`refreshDecks`) rather than the full listing (`reload`, used just for the initial fetch) - a full reload also collapses every expanded course, which would visibly close the one you were just looking at right after you renamed or deleted something in it.

`<NotesEditor>` is keyed on the open deck's notes path (`src/renderer/src/App.tsx`): switching decks without leaving the editor screen would otherwise leave it mounted, and TipTap's `useEditor` only reads its initial content once at mount - without the key, the editor would silently keep showing the previous deck's content after a switch.

## Search

A search box at the top of the Home screen (typing debounces 250ms, then searches) finds matches across every course and deck in the library, not just the one you have open. There's no separate search index to build or keep in sync: `src/main/search.ts` walks every course folder, parses each deck's `.md` file with the same `parseNotesDocument` the editor uses, and matches the query against each slide's own typed notes and its pre-filled extracted text (`src/notes-format/search.ts`'s `searchSlides`, plain case-insensitive substring matching - no stemming or ranking). Simple rather than scalable, deliberately: a personal collection of course notes is at most a few dozen decks, well within what a fresh file walk can search on every keystroke, and it can never go stale the way a maintained index could.

Results are grouped by course/deck with a short snippet, capped at 50 total so a broad query against a large library doesn't return an unusably long list. Clicking one opens that deck and scrolls straight to the matching slide, the same way advancing the slide viewer does (`goToSlideSection`) - `handleOpenDeck` in `App.tsx` takes an optional target page for this, queued in a ref and consumed once the newly-opened deck's editor instance actually exists (it remounts fresh per deck, so the jump can't happen any earlier than that).

## Review mode

A "Review" button (top-left of the editor screen, next to Home and Hide/Show slides) opens a modal (`ReviewMode.tsx`) listing just the current deck's starred slides. `tiptap/navigate.ts`'s `listBookmarkedPages()` walks the open editor's live doc for `slideSection` nodes with `bookmarked: true` at the moment the button is clicked, so the list can never be stale from a star toggled earlier in the session.

The modal shows one starred slide's image at a time with Prev/Next over just that subset (not every slide, unlike the main slide viewer) and a "Go to this slide" button that closes the modal and jumps the main view there via the same `goToSlideSection`/`handleNavigate` path a search result or the normal slide viewer uses. With no starred slides yet, it says so instead of showing an empty panel.

This deck-scoped mode was deliberately kept as its own slice first, the same way search started deck-scoped before growing to the whole library (see "Library-wide review" below for the part that actually grew it, once that became its own slice too).

## Library-wide review

A "Review starred slides" button on Home opens a second, library-wide modal (`LibraryReviewMode.tsx`) - every starred slide across every course and deck, not just the open one, the same way search already covers the whole library rather than one deck. `main/library-review.ts`'s `listLibraryBookmarks()` walks every course folder and parses every top-level `.md` file in it (the same walk `searchLibrary` already does, so a course's `exports/` subfolder is already invisible here too), collecting every slide with `bookmarked: true` along with which course and deck it came from.

Each entry shows its `course / deck - Slide N` location, same as a search result does, since - unlike the deck-scoped modal - there's no single open deck to leave implicit. Since this scan never opens an editor instance for any of the decks it finds, the slide thumbnail's image path is rebuilt from the deck's own file name using the same naming convention `loadDeck` relies on (`shared/slide-asset-path.ts`), rather than being read off a `ViewerSlide` the editor already built. "Go to this slide" closes the modal and calls the same `handleOpenDeck` a search result or a course/deck row click on Home uses - it can open a _different_ deck entirely, not just move the cursor within the currently open one.

## Slide outline

An "Outline" button next to Review opens a modal (`SlideOutline.tsx`) with every slide's thumbnail in a grid, for jumping straight to one instead of stepping through Prev/Next (or Alt+Arrow) one at a time - the main navigation friction once a deck gets long. Unlike Review mode, it always covers every slide, not just starred ones. The current slide's thumbnail gets the same blue accent used elsewhere for "this is where you are" (`aria-current`, matching the current-deck marker on Home). Each thumbnail button has an explicit `aria-label` (`Slide N`) rather than relying on its image `alt` plus a page-number caption to compose an accessible name on their own, which would otherwise read as something like "Slide 1 1."

Clicking a thumbnail closes the modal and jumps the same way Review mode's "Go to this slide" does. Building this surfaced a real bug in the shared focus-trap hook used by every modal (see "Accessibility" below): its unconditional "restore focus to whatever opened this" on close was firing _after_ the jump's own "focus the notes editor" call, silently stealing focus back to the Outline button - the slide viewer updated correctly, but typing right after a jump went nowhere. Caught by an e2e test that types immediately after jumping and checks the text actually landed in the editor, not just that the slide number changed; fixed by only restoring focus on close when nothing else has already claimed it (now also covered by the same kind of test for Review mode's jump, which had the identical latent bug but no test checking for it until now).

## Export

"Export" (editor screen, next to Outline) writes the open deck's notes as a single, readable Markdown file; a matching icon button on each course's row on Home (`CourseDeckList.tsx`) does the same for every deck in that course at once. Both are thin wrappers (`main/export-writer.ts`) around pure functions in `notes-format/export-markdown.ts` - `exportDeckToMarkdown`/`exportCourseToMarkdown` - kept there, with their own unit tests, the same way parsing and serializing already are.

Unlike the deck's own saved file, an export drops the front matter and the `<!-- slide: ... -->` machine-readable markers (nothing reads an export back in - it's meant to be read, or printed, not parsed), and skips a slide's quote/notes entirely when there's nothing in them rather than leaving an empty blockquote line. A course export just concatenates every deck's own export, each keeping its own `# course - deck` heading, separated by a `---` divider.

Exports are written to a dedicated `exports/` subfolder inside the course folder, not the course root - sitting there directly would make the export file show up as if it _were_ one of the decks, since `library:listDecks` and search both just glob every top-level `.md` file in a course folder; a subfolder is invisible to both without either needing to know an export file exists at all (confirmed in `e2e/export.spec.ts`). This also means every image reference inside an export needs a `../` prefix to still resolve from one level deeper than the `assets/...` paths are relative to.

PDF export was considered and deliberately skipped for now (agreed 2026-10-10) - it would need either a markdown-to-HTML renderer or printing the actual rendered notes editor via Electron's `printToPDF`, real scope on its own rather than a quick addition to the Markdown path above.

## Keyboard shortcuts

The goal is to eventually drive the whole app without touching the mouse; shortcuts are added incrementally rather than all at once. The registry lives in `src/shared/keybindings.ts` (action id, label, default binding) so adding a new one doesn't require touching the config-loading or guide code.

- Every shortcut is user-configurable via a hand-edited `keybindings.json` in the app's user data folder, kept separate from the internal `config.json` since it's meant to be opened in a text editor. It's created pre-filled with the current defaults the first time the app reads it. Changes take effect on the next launch (no live file-watching).
- An in-app "Hotkeys" guide (button, top-right of the editor screen) lists the actions and their currently-resolved bindings - a user's overrides, not just the defaults - and shows the config file's path.
- Currently configurable: next slide (`Alt+ArrowRight`), previous slide (`Alt+ArrowLeft`), toggle snip mode (`Alt+S`), bookmark the current slide (`Alt+B`), hide/show the slide panel (`Alt+P`), and save now (`Ctrl+S`, forces an immediate flush instead of waiting for the autosave debounce). Next/prev/toggle-snip are matched in `SlideViewer.tsx`'s own listener (state they act on lives there); bookmark/panel/save are matched in a separate listener in `App.tsx` (state they act on lives there instead). Switching capture mode isn't on this list - it isn't an existing action to attach a shortcut to (mode is only chosen once, at import time), so adding a shortcut for it would mean building that feature first, not just wiring a key to it.

## Accessibility

Every modal (`RenamePrompt`, `ConfirmDeletePrompt`, `MathPrompt`, `RecoveryPrompt`, `HotkeysGuide`, `ReviewMode`) shares one hook, `hooks/use-modal-focus-trap.ts`, rather than six separate implementations of the same behavior a plain backdrop-and-panel `<div>` doesn't get for free the way a native `<dialog>` would:

- **Initial focus** lands on the panel's first focusable element, unless something inside it already claimed focus first (an input with its own `autoFocus`, as in `RenamePrompt`/`MathPrompt`).
- **Tab/Shift-Tab wrap** within the panel's focusable elements instead of escaping to whatever's behind the backdrop.
- **Escape** closes the modal (wired to each one's existing cancel/close/discard handler - there's no separate "close" concept to add).
- **Focus returns** to whatever triggered the modal once it closes, captured as the hook's very first `useRef` initializer - evaluated during the component's first render, before React commits the DOM and _before_ an `autoFocus` field (if any) has had a chance to steal focus into the modal itself. Capturing it inside a `useEffect` instead (the first attempt) was too late for exactly that reason - a real bug caught by `e2e/accessibility.spec.ts`, not just a theoretical one. Restoring it is itself conditional on nothing else having already claimed focus by the time this runs (`document.activeElement` still being `<body>`) - without that check, a modal whose own close action focuses somewhere more specific (Review mode's and the slide outline's "jump to this slide," which focus the notes editor) would have that focus silently stolen back to the trigger button instead. See "Slide outline" above for how that one was actually found.

Beyond the modals: the bookmark star button (`tiptap/slide-section.ts`) now has an explicit `aria-label` matching its `title` (bookmarked/unbookmarked) - a `title` alone isn't reliably read as an accessible name by every screen reader, unlike `aria-label`. The slide/notes pane divider (`.pane-resizer` in `App.tsx`) - an ARIA `separator`, which the role's own spec expects to support arrow-key resizing when focusable - previously only worked by dragging; it's now `tabIndex={0}` with `aria-valuenow`/`-min`/`-max` and a Left/Right `onKeyDown` handler that nudges and persists the split the same way a drag does.

## Crash safety and error handling

Failures that happen outside the normal flow - an uncaught exception or unhandled promise rejection in the main process, or the renderer process itself crashing - are caught and logged to `crash.log` in the app's user data folder (`main/crash-log.ts`), rotated to a single `.1` backup past 2MB rather than growing unbounded. A renderer crash specifically (`webContents`' `render-process-gone` event, excluding a normal `clean-exit`) triggers an automatic `reload()` of the same window instead of leaving it permanently blank and dead - the renderer's in-memory state is gone either way, so reloading just re-runs the normal startup flow (reopening the last-saved deck from disk, same as a fresh launch). Capped at 3 consecutive reload attempts so a renderer that crashes immediately on every load can't loop forever. Verified in `e2e/crash-recovery.spec.ts` via Electron's own `forcefullyCrashRenderer()` testing hook; since that invalidates Playwright's CDP session for the crashed renderer, recovery is checked through a second, independent CDP connection to the main process (`app.evaluate` checking `webContents.isCrashed()`) rather than through the now-dead page object.

A separate, much shorter-debounced recovery snapshot (`main/recovery.ts`) now closes the "mid-keystroke between autosave's debounce ticks" gap left above: every change to the open deck's notes schedules both the real save (1.5s debounce, unchanged) and a lightweight snapshot (400ms debounce) written to its own file in `userData/recovery/<hash of the deck's absolute notes path>.md` - never the real notes file itself, so a snapshot write can't race with or corrupt the one the rest of the app treats as authoritative. Every real save (debounced or flushed) clears its deck's snapshot immediately after writing, since the real file is then at least as fresh as anything the snapshot could hold; a normal close always flushes, so a snapshot only still exists the next time a deck is opened (at startup or by switching to it) if the last session ended without that ever happening - the signal `App.tsx` uses to show `RecoveryPrompt`, offering to restore the snapshot's content (and, since it's a full serialized notes document itself, reusing `parseNotesDocument`/`notesDocumentToEditorContent` the same way the real file is loaded) or discard it. Restoring immediately flushes the restored content as the real file rather than leaving it to the debounce, and explicitly re-homes the cursor on whatever slide you were on before restoring (`goToSlideSection`) - `editor.commands.setContent` resets the selection to wherever the fresh document happens to put it, which without correcting would otherwise get persisted as your "current page" and land the next launch on the last slide instead of where you actually were (a real bug caught by `e2e/crash-resistant-autosave.spec.ts`, which simulates a true crash via `process.exit(1)` from inside the main process - skipping the close handler's flush entirely, unlike `app.close()` - rather than anything synthetic).

A React error boundary (`components/ErrorBoundary.tsx`, wrapping `<App>` in `main.tsx`) catches a render/lifecycle error anywhere in the tree and replaces the screen with a plain "Something went wrong" / Reload fallback instead of an unmounted, permanently blank window - React error boundaries only catch render-path errors, not ones from event handlers or async code (a rejected promise, a `setTimeout` callback), so this is a backstop for crashes-while-rendering specifically, not a catch-all. Not covered by an automated test: reliably forcing a render-path error from the outside (as opposed to from code written to deliberately throw) would mean adding a test-only hook into production code for no purpose beyond the test itself, which isn't worth it for behavior this well-established in React itself - verified instead by the full suite continuing to pass with the boundary in place, i.e. that it doesn't break anything in normal use.

The other kind of failure - an IPC call that actually completes, just with an error - gets a small dismissable `Toast` banner (`App.tsx`'s `showToast`, auto-dismisses after 6s) instead of failing silently into the console: a failed save, a failed snip, or a failed deck-open. A failed save specifically does _not_ clear the deck's recovery snapshot (only a successful one does - see above), so a save failure can't make things worse by throwing away the one copy of recent changes that did make it to disk. Import, rename, and delete already had their own inline error display from earlier slices (`importStatus.kind === 'error'`, `HomeScreen`'s `modalError`) and were left as-is rather than switched to toasts, since an error shown right next to the action that caused it is more useful than a generic banner elsewhere on screen. Verified in `e2e/error-surfacing.spec.ts`, which replaces the real `notes:writeFile`/`assets:saveSnip` IPC handlers with ones that throw (the same technique the existing dialog stubs use) to simulate failures - a full disk, a permissions error - that aren't practical to trigger for real inside a test.

This still doesn't cover a true crash of the main process itself (as opposed to the renderer, or a hard kill of the whole app as simulated above) - main-process state here is minimal (mostly just forwarding IPC calls), so the exposure is small, but it's not nothing.

## Theme

The app follows the OS light/dark setting (`prefers-color-scheme`) rather than being hardcoded dark - Chromium (and so Electron) already tracks the OS setting against that media query with no wiring needed on the app's side. `assets/base.css` keeps a handful of fixed color constants (`--ev-c-white`/`--ev-c-black` and their soft/mute variants) that never change, and defines the actual theme as _semantic_ tokens built from them (`--color-background`, `--color-text`, `--ev-c-gray-*`, `--ev-c-text-*`, `--ev-button-alt-*`) - light as the plain `:root` default, dark as an override under `@media (prefers-color-scheme: dark)`. The rest of `main.css` already read colors through these tokens rather than literal hex values almost everywhere, so most of the UI picked up both themes for free; the couple of places with a literal color (the `==highlight==` mark's gold background, the Restore button's blue) are intentional fixed pairings of a background with readable text on it, not meant to track the page theme, so they're unchanged. No in-app toggle yet - just the OS preference. Verified in `e2e/theme.spec.ts` via Playwright's `page.emulateMedia({ colorScheme })`, checking the actual computed background color changes between the two.

## Risks and notes

- Windows filesystem: case-insensitive paths, forbidden characters in file names, briefly locked files. Autosave uses temp file plus rename with retries.
- Slide revisions: page numbers are not stable identifiers, so keep the text fingerprint from the start.
- Editor lock-in: building on a ProseMirror-based editor keeps options open, but a custom slide block is the main technical risk. Prototype it early.
- Electron is heavy on RAM and download size. Accepted as a trade-off.
- Unsigned Windows installers trigger SmartScreen warnings. Ignore for personal builds; decide on signing before a public release.

## Later ideas

- Mac and Linux builds.
- More keyboard shortcuts (switch capture mode, ...) added to the `src/shared/keybindings.ts` registry, working toward never needing the mouse during a lecture.
- Plugin support. The natural hooks already exist as data-driven lists - `createNoteExtensions()` (TipTap nodes/marks) and the slash-command item list - so letting a plugin register more entries into those is mostly mechanical. The real decision is trust: plain JS loaded from a local folder with full Node/Electron privilege (simple, Obsidian-style, fine if the user chooses what they install) versus a sandboxed plugin API (real engineering effort, only worth it for a public plugin registry of untrusted code). Start with the trusted/local-folder model and only the editor-extension hook if this is ever picked up.

## Backlog

Agreed on 2026-10-09 towards a "production quality" app, in this order - one slice per session, same as slice 1's items. Feature/flow work first, then hardening/polish.

1. Editor typing fixes - Tab-as-indent and no longer pre-filling slide-by-slide text. **Done**, see "Rich text" above and "First slice" item 3.
2. More keyboard shortcuts - extend `src/shared/keybindings.ts` beyond next/previous slide (snip, save, mode switch, ...). **Done**, except mode switch (not an existing action - see "Keyboard shortcuts" above).
3. Review mode - a screen to flip through starred/bookmarked slides. **Done**, scoped to the current deck - see "Review mode" above.
4. Flow/UX improvements to existing screens - scoped on 2026-10-09 into the three items below, from specific feedback after using the app:
   - Remember position in a deck. **Done**, see "Switching courses and decks" above.
   - Add a new deck to an existing course without retyping its exact name on the import screen. **Done**, see "Switching courses and decks" above.
   - Home screen visual redesign. **Done** - `CourseDeckList.tsx`: course rows are now bold with a disclosure chevron, deck rows lighter/indented beneath them; Rename/Delete/Add-deck are small icon buttons that fade in on row hover/focus instead of permanent bordered text buttons competing with the primary action; the currently-open deck is marked with a calm blue accent (matching the link color used elsewhere) instead of the same red used for Delete, so "you are here" no longer reads as a warning. Aria-labels (e.g. `Delete ${deckName}`) are unchanged, so this was a pure visual pass - no existing test needed updating.
5. Reorganize `src/renderer/src`'s file layout (agreed 2026-10-09). **Done** - the ~18 files that used to sit flat alongside `App.tsx` are now grouped into `components/` (screens and dialogs), `hooks/` (`use-course-browser.ts`), and `lib/` (`notes-doc-bridge.ts`, `join-path.ts`, `pdf-import.ts`); `tiptap/` was already its own folder and didn't move. `App.tsx`, `main.tsx`, and `env.d.ts` stay at the top level as the entry point. Pure file moves plus the relative-import updates they required (via `git mv`, so history follows each file) - no behavior change, verified by the full typecheck/lint/unit/e2e suite passing unchanged.
6. Main-process crash safety - catch `uncaughtException`/`unhandledRejection` in main, log to a rotating file in `userData`, handle `render-process-gone` (attempt reload instead of a dead window). **Done**, see "Crash safety and error handling" above.
7. Crash-resistant autosave - a lightweight recovery snapshot alongside the debounced save, so a hard crash between debounce ticks loses at most a few keystrokes instead of relying solely on the close-time flush; detect and offer recovery on next launch if one exists. **Done**, see "Crash safety and error handling" above.
8. Renderer error boundary + surfaced IPC errors - a React error boundary around the editor screen with a safe fallback (never a blank white window), plus a toast/banner for failed import/rename/delete/save instead of silent console errors. **Done**, see "Crash safety and error handling" above.
9. Empty/loading states - explicit empty states for "no courses yet," "no decks in this course," and "no search results." **Done**, see "Switching courses and decks" above - all three already existed from earlier slices; the real gap found and fixed here was a loading-vs-empty distinction when expanding a course.
10. Accessibility pass - focus trapping + restore for the modals (`RenamePrompt`, `ConfirmDeletePrompt`, `MathPrompt`), ARIA labels on icon-only buttons, keyboard-operability audit. **Done**, see "Accessibility" above.

Feature ideas agreed on 2026-10-10, added to the end of the backlog (order among these and items 6-10 above still to be picked per session, same as before):

11. Slide outline/thumbnail strip - a way to jump straight to any slide (a thumbnail rail or a list) instead of only Prev/Next/Alt+Arrow one at a time. The main navigation friction once a deck gets long. **Done**, see "Slide outline" above.
12. Light theme - the app is currently hardcoded dark (`assets/base.css`'s `:root` variables). **Done**, see "Theme" above.
13. Export - merge a deck's (or a whole course's) notes into a single PDF or combined Markdown file, for printing or sharing a study guide. **Done** for Markdown, see "Export" above; PDF deliberately skipped (see there too).
14. Library-wide Review mode - extend Review mode (currently scoped to the open deck - see "Review mode" above) to flip through starred slides across the whole library, the same way search already does. **Done**, see "Library-wide review" above.
15. Audio recording with timestamps tied to notes, local transcription to fill gaps. (Promoted from "Later ideas.")
16. Pen and touch input for handwriting on slides. (Promoted from "Later ideas.")
17. Re-matching notes to a revised deck - a professor re-uploads updated slides; match slides by content (page numbers aren't stable - see "Risks and notes") rather than starting the deck's notes over, and decide how to merge with notes already written for the old version. The biggest lift of this group. (Promoted from "Later ideas"; also the one non-goal explicitly called out as "planned, not in the first slice" from the start - see "Non-goals for now.")

## Open questions

None outstanding for slice 1. Mac/Linux support stays a later idea (see "Later ideas"); re-matching a revised deck, audio/transcription, and library-wide review mode are now tracked in "Backlog" above instead of just "revisit later."
