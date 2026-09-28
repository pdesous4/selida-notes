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
  const pdf = await pdfjsLib.getDocument({ data: pdfBytes }).promise
  const slides: RenderedSlide[] = []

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

    await page.render({ canvas, canvasContext: context, viewport }).promise

    const textContent = await page.getTextContent()
    const extractedText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()

    const png = await canvasToPng(canvas)

    slides.push({ page: pageNumber, extractedText, png })
    onProgress?.(pageNumber, pdf.numPages)
  }

  return slides
}
