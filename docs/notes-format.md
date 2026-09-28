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
---
```

- `selida` — the schema version. Parsing a document with a version other
  than `1` throws, so future format changes can be introduced deliberately.
- `course` — the course name as given at import time.
- `deck` — the original deck's file name, kept for reference (page numbers
  in the notes file are not assumed to be stable across re-imports of a
  revised deck).

## Slide sections

After the front matter, one section per slide, separated by a single blank
line:

```markdown
<!-- slide: page=5 fp="a1b2c3" -->

## Slide 5

![slide 5](assets/week03-005.png)

> Text extracted from the slide, as a quote block.

My own notes about what the professor said.
```

- The HTML comment is the machine-readable anchor for the section: `page` is
  the slide's page number in the deck at import time, and `fp` is a short
  fingerprint of the slide's extracted text (see below). Neither the
  heading, the image line, nor the blockquote is parsed for meaning beyond
  their fixed positions — the comment is the source of truth.
- The `## Slide N` heading is for human readability only.
- The image line links to the cropped slide image in `assets/`.
- The blockquote holds the text PDF.js extracted from the slide, unedited.
- Everything after the blockquote's trailing blank line, up to the next
  slide marker (or end of file), is the student's own notes for that slide.
  This region is free-form Markdown — headings, lists, snipped images, math
  — and is treated as an opaque block by the parser.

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
