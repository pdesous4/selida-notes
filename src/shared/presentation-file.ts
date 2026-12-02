// PowerPoint decks are imported by converting them to PDF first (see
// main/pptx-convert.ts) and then going through the ordinary PDF import, so
// everything downstream - rendering, fingerprints, the archived deck file -
// only ever deals with PDFs.

const PRESENTATION_EXTENSIONS = ['.pptx', '.ppt']

function extensionOf(filePath: string): string {
  const name = filePath.split(/[\\/]/).pop() ?? filePath
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot).toLowerCase() : ''
}

export function isPresentationFile(filePath: string): boolean {
  return PRESENTATION_EXTENSIONS.includes(extensionOf(filePath))
}

// "Week 3.pptx" -> "Week 3.pdf". Used as the deck's file name, since the
// converted PDF is what gets archived in the course's decks folder.
export function pdfFileNameFor(filePath: string): string {
  const name = filePath.split(/[\\/]/).pop() ?? filePath
  const extension = extensionOf(name)
  const stem = extension ? name.slice(0, -extension.length) : name
  return `${stem}.pdf`
}

// Any file the app can import as a slide deck: a PDF, or a PowerPoint file
// it converts to one. Used to tell a dropped deck apart from anything else
// dropped on the window.
export function isDeckFile(filePath: string): boolean {
  return extensionOf(filePath) === '.pdf' || isPresentationFile(filePath)
}
