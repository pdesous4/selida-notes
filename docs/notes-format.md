# Notes file format (selida: 1)

A course is a folder. Each deck imported into that course gets one Markdown
file, plus an `assets` folder holding the slide images cropped from that
deck's PDF. The parser and serializer live in `src/notes-format/` and have no
UI or Electron dependency, so any tool can read or write this format.

## Front matter

Every notes file starts with a front matter block:

```markdown
---
selida: 1
course: CS101
deck: week03.pdf
mode: slide-by-slide
---
```

- `selida` — the schema version. Parsing a document with a version other
  than `1` throws, so future format changes can be introduced deliberately.
- `course` — the course name as given at import time.
- `deck` — the original deck's file name, kept for reference (page numbers
  in the notes file are not assumed to be stable across re-imports of a
  revised deck).
- `mode` — the capture mode chosen at import time, `slide-by-slide` or
  `continuous` (see "Capture modes" below). It has no effect on parsing —
  each section already carries its own filled/empty state — so it exists
  purely as a record of which convention the deck was imported under. Files
  written before this field existed are treated as `slide-by-slide`.

## Slide sections

After the front matter, one section per slide, separated by a single blank
line. A section is either **filled**, with the slide's image pre-filled (the
extracted text is no longer copied into the quote line below the image - see
"Capture modes" - so for a newly imported deck it's just empty, as here):

```markdown
<!-- slide: page=5 fp="a1b2c3" -->

## Slide 5

![slide 5](assets/week03-005.png)

>

My own notes about what the professor said.
```

or has **no header**, going straight from the heading to free-form notes:

```markdown
<!-- slide: page=6 fp="d4e5f6" noheader -->

## Slide 6

![snip from slide 6](assets/week03-snip-6.png)
```

- The HTML comment is the machine-readable anchor for the section: `page` is
  the slide's page number in the deck at import time, `fp` is a short
  fingerprint of the slide's extracted text (see below), and two optional,
  order-independent flag tokens can follow: `noheader` (no pre-filled image
  or quote - see below) and `bookmarked` (the slide is starred, via the
  star button in its heading, for later review). Neither the heading, the
  image line, nor the blockquote is parsed for meaning beyond their fixed
  positions — the comment is the source of truth.
- The `## Slide N` heading is for human readability only.
- In a filled section, the image line links to the cropped slide image in
  `assets/`. The blockquote line used to hold the text PDF.js extracted from
  the slide; newly imported decks leave it empty (just `>`, as above) since
  that text is no longer pre-filled into the notes - only decks imported
  before this changed still have real text there, and the UI only renders
  the quote box at all when it's non-empty, so an empty one is invisible.
- In a `noheader` section, there is no image line and no blockquote — the
  slide's own rendered image still exists in `assets/` (the slide viewer
  always shows every page, regardless of mode), it's just not referenced
  from this section unless the student snips it in.
- Everything after the header (or, for `noheader`, right after the heading's
  blank line), up to the next slide marker (or end of file), is the
  student's own notes for that slide. This region is free-form Markdown and
  is treated as an opaque block by the parser: `src/notes-format/` never
  looks inside it, so any Markdown the editor can produce round-trips
  through this layer untouched. See "Rich text" below for what that
  actually includes. A snipped, pasted or dropped image is written here as
  a normal `![alt](assets/...)` line on its own, whether the section is
  filled or not. "Full slide" is a snip of the whole slide, saved and
  written exactly like any other snip. When the path contains a space or parentheses - usually
  because the deck's name does, e.g. `Lecture 3-snip-2-....png` - it is
  wrapped in angle brackets, `![alt](<assets/Lecture 3-snip-2-....png>)`,
  which is CommonMark's form for such paths. Without the brackets the line
  isn't valid Markdown image syntax and would be read back as plain text.
- Files saved by versions before that was fixed can hold snips as text: an
  escaped line, `!\[snip from slide N\](assets/...)`, or just
  `snip from slide N`. The app repairs both when it opens the deck
  (`src/notes-format/repair-snips.ts`): the first is un-escaped, and the
  second is relinked to an unused `<deck>-snip-<N>-<time>.png` in
  `assets/`, oldest first. A line is only changed when that image exists,
  and never inside a fenced code block.

## Rich text

The free-form notes region supports real Markdown, not just plain text:
bold/italic/strikethrough, headings (levels 3-6 only - 1-2 are reserved for
the slide's own `## Slide N` heading), lists (including `- [ ]` task
lists), blockquotes, inline and fenced code, links, tables (GFM pipe
syntax), `==highlighted text==`, and math (`$inline$` / `$$block$$`,
rendered with KaTeX, matching the "Decisions" table's choice of KaTeX for
math).

The conversion between this Markdown and the editor's rich content happens
in `src/renderer/src/notes-doc-bridge.ts`, via `@tiptap/markdown` running in
a small headless (never displayed) editor instance that shares its
extension list with the real one (`src/renderer/src/tiptap/extensions.ts`),
so anything the real editor can produce, the converter can read back. The
one exception is `==highlighted text==`: the official Highlight extension
has no built-in Markdown support, so `src/renderer/src/tiptap/highlight.ts`
adds it by hand (without this, highlighted text would be silently dropped
from the saved file, not just unhighlighted).

## Capture modes

Chosen once, at import time:

- **Slide-by-slide** — every section starts with its slide image already in
  place, as in the first example above. Sections originally also started
  with the slide's extracted text pre-filled as a quote; that's no longer
  the case (see "Slide sections" above) - the image is there to recognize
  the slide, and typing is left entirely to the student.
- **Continuous** (the default) — every section starts with no header, as in
  the second example above. The student selects what goes into their notes
  by snipping a region of the current slide (see the app's snip tool); to
  bring in an entire slide, snip a region covering the whole thing. Nothing
  is added automatically.

Both modes use the same per-slide section skeleton, so slide navigation
(jumping the cursor to the current slide's section) works identically in
either mode — the only difference is whether a section starts with content
already in it.

## Fingerprinting

`computeFingerprint()` hashes the slide's extracted text (whitespace
normalized) with FNV-1a, producing an 8-character hex string. It is not
cryptographic — it exists so that when a professor uploads a revised deck,
sections can be re-matched to the closest surviving slide by fingerprint
even though page numbers shifted. Re-matching itself is not implemented yet
(see spec.md's non-goals for the first slice); only the fingerprint field is
in place from the start, so it does not need a migration later.

## Round-tripping and whitespace

`parseNotesDocument(serializeNotesDocument(doc))` reproduces `doc` exactly,
with one normalization: trailing blank lines at the very end of a slide's
notes are not preserved (an editor typically doesn't distinguish "notes end
here" from "notes end here, followed by three blank lines"). No characters
or words are ever dropped — only trailing empty lines at a section boundary.

## File name sanitization

Course names and deck/slide titles are sanitized with
`sanitizeFileNamePart()` before being used in file or folder names, since
Windows forbids `< > : " / \ | ? *` and control characters, silently drops
trailing dots and spaces, and reserves names like `CON` and `LPT1`.
