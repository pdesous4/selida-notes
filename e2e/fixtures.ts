import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

// Synthetic slide decks for the e2e tests, generated from the content below
// (by global-setup.ts, before any test runs) instead of checked in as
// binary PDFs or read from a real lecture on someone's disk - so the suite
// runs the same on any machine, including CI.
//
// Deck names come from the file name, which is why they're "Lecture 3" and
// "Lecture 2": the tests assert on those names in the library list.

const FIXTURE_DIR = join(__dirname, '.fixtures')

export const LECTURE_3 = join(FIXTURE_DIR, 'Lecture 3.pdf')
export const LECTURE_2 = join(FIXTURE_DIR, 'Lecture 2.pdf')

interface Slide {
  title: string
  bullets: string[]
  // A few slides get a small bar chart, so there's a diagram worth
  // snipping and the slides look like real lecture slides.
  chart?: number[]
}

// Every slide's text is unique: slides are matched across deck revisions
// by a fingerprint of their text, so duplicates would make matching
// ambiguous. Lecture 3 needs at least 12 slides (the outline test jumps
// to slide 12).
export const LECTURE_3_SLIDES: Slide[] = [
  { title: 'Sorting Algorithms', bullets: ['Lecture 3', 'Comparison sorts and their costs'] },
  {
    title: 'Why sort?',
    bullets: ['Binary search needs sorted input', 'Duplicates become neighbours']
  },
  {
    title: 'Selection sort',
    bullets: ['Find the minimum, swap it to the front', 'Always O(n^2) comparisons']
  },
  {
    title: 'Insertion sort',
    bullets: ['Grow a sorted prefix one item at a time', 'O(n) on nearly sorted input']
  },
  {
    title: 'Comparing quadratic sorts',
    bullets: ['Comparisons for n = 1000'],
    chart: [500, 250, 480]
  },
  {
    title: 'Merge sort',
    bullets: ['Split in half, sort each half, merge', 'O(n log n) in every case']
  },
  {
    title: 'The merge step',
    bullets: ['Two pointers walk both halves', 'Needs O(n) extra space']
  },
  {
    title: 'Quicksort',
    bullets: ['Partition around a pivot, recurse', 'Average O(n log n), worst O(n^2)']
  },
  {
    title: 'Choosing a pivot',
    bullets: ['Random pivot avoids adversarial input', 'Median of three is a cheap heuristic']
  },
  {
    title: 'Running time in practice',
    bullets: ['Milliseconds to sort one million integers'],
    chart: [120, 95, 140, 60]
  },
  {
    title: 'Stability',
    bullets: ['Stable sorts keep equal keys in input order', 'Merge sort is stable']
  },
  {
    title: 'Lower bound for comparison sorts',
    bullets: ['Decision tree has n! leaves', 'So any comparison sort needs Omega(n log n)']
  },
  {
    title: 'Counting sort',
    bullets: ['Not a comparison sort', 'O(n + k) for keys in 0..k']
  },
  {
    title: 'Summary',
    bullets: ['Quadratic sorts are fine for tiny inputs', 'Use O(n log n) sorts otherwise']
  },
  {
    title: 'Practice problems',
    bullets: ['Trace merge sort on 5 3 8 1', 'Find a worst case for quicksort']
  }
]

// Shares no slide with Lecture 3, for the "update with an unrelated PDF"
// case and anywhere a second, different deck is needed.
export const LECTURE_2_SLIDES: Slide[] = [
  { title: 'Big-O Notation', bullets: ['Lecture 2', 'Describing how running time grows'] },
  {
    title: 'Definition',
    bullets: ['f(n) is O(g(n)) if f(n) <= c g(n) for large n', 'Constants are ignored']
  },
  {
    title: 'Common growth rates',
    bullets: ['1, log n, n, n log n, n^2, 2^n'],
    chart: [10, 30, 60, 90, 150]
  },
  {
    title: 'Big-Omega and Big-Theta',
    bullets: ['Omega is a lower bound', 'Theta means both bounds hold']
  },
  {
    title: 'Analysing loops',
    bullets: ['Nested loops multiply', 'Sequential loops add']
  },
  { title: 'Recap', bullets: ['Drop constants and lower-order terms'] }
]

const WIDTH = 960
const HEIGHT = 540
const ACCENT = rgb(0.31, 0.56, 0.91)

function drawSlide(page: PDFPage, slide: Slide, fonts: { bold: PDFFont; regular: PDFFont }): void {
  page.drawRectangle({ x: 0, y: HEIGHT - 110, width: WIDTH, height: 110, color: ACCENT })
  page.drawText(slide.title, {
    x: 60,
    y: HEIGHT - 72,
    size: 40,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  })
  slide.bullets.forEach((bullet, index) => {
    page.drawText(`- ${bullet}`, {
      x: 70,
      y: HEIGHT - 180 - index * 44,
      size: 26,
      font: fonts.regular,
      color: rgb(0.15, 0.15, 0.2)
    })
  })
  if (slide.chart) {
    const max = Math.max(...slide.chart)
    slide.chart.forEach((value, index) => {
      page.drawRectangle({
        x: 520 + index * 70,
        y: 60,
        width: 48,
        height: (value / max) * 220,
        color: ACCENT
      })
    })
  }
}

async function writeDeck(path: string, slides: Slide[]): Promise<void> {
  const pdf = await PDFDocument.create()
  const fonts = {
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    regular: await pdf.embedFont(StandardFonts.Helvetica)
  }
  for (const slide of slides) {
    drawSlide(pdf.addPage([WIDTH, HEIGHT]), slide, fonts)
  }
  // Fixed dates so the bytes are the same on every run.
  pdf.setCreationDate(new Date(0))
  pdf.setModificationDate(new Date(0))
  writeFileSync(path, await pdf.save())
}

export async function writeFixtureDecks(): Promise<void> {
  mkdirSync(FIXTURE_DIR, { recursive: true })
  await writeDeck(LECTURE_3, LECTURE_3_SLIDES)
  await writeDeck(LECTURE_2, LECTURE_2_SLIDES)
}
