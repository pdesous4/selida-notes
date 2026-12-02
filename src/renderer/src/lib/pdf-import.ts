import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export interface RenderedSlide {
  page: number
  extractedText: string
  png: Uint8Array
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode slide as PNG'))
        return
      }
      blob
        .arrayBuffer()
        .then((buffer) => resolve(new Uint8Array(buffer)))
        .catch(reject)
    }, 'image/png')
  })
}

export async function renderPdfSlides(
  pdfBytes: Uint8Array,
  onProgress?: (page: number, total: number) => void
): Promise<RenderedSlide[]> {
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes })
  const pdf = await loadingTask.promise
  const slides: RenderedSlide[] = []

  // Everything rendered here is let go as soon as it's been turned into a
  // PNG, rather than left for garbage collection: on a 150-slide deck,
  // keeping the document, its page caches and each slide's full-size
  // canvas around left the app holding ~500 MB more after an import than
  // after simply reopening the same deck (see spec.md backlog item 33).
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 2 })

      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      const context = canvas.getContext('2d')
      if (!context) {
        throw new Error('Could not get a 2D canvas context to render the slide')
      }

      try {
        await page.render({ canvas, canvasContext: context, viewport }).promise

        const textContent = await page.getTextContent()
        const extractedText = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()

        const png = await canvasToPng(canvas)

        slides.push({ page: pageNumber, extractedText, png })
      } finally {
        // A zero-size canvas releases its pixel buffer right away.
        canvas.width = 0
        canvas.height = 0
        page.cleanup()
      }
      onProgress?.(pageNumber, pdf.numPages)
    }
  } finally {
    // Destroying the loading task frees the document and its worker.
    await loadingTask.destroy()
  }

  return slides
}
