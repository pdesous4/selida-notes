// Rules for images stored in a course's assets folder and embedded in the
// notes - snips from a slide (including "Full slide", a snip of the whole
// slide), and images pasted or dropped into the notes.
// Pure functions with no DOM or Node imports, so both the renderer (which
// prepares and names the file) and the main process (which refuses
// anything else before writing it) use the same rules.

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp'
}

const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp'])

// Wider than this, a pasted or dropped image is scaled down before saving.
// Plenty sharp for notes, while a 12-megapixel phone photo shrinks from
// several MB to a few hundred KB.
export const MAX_NOTE_IMAGE_WIDTH = 2000

// Quality used when a photo is re-encoded as JPEG after scaling down.
export const NOTE_IMAGE_JPEG_QUALITY = 0.85

// The file extension to save an image as, or null if it isn't a kind of
// image the notes accept (e.g. a TIFF, an SVG, or not an image at all).
export function noteImageExtension(mimeType: string): string | null {
  return EXTENSION_BY_MIME_TYPE[mimeType] ?? null
}

export type ImageResizePlan =
  | { kind: 'keep' }
  | { kind: 'resize'; width: number; height: number; mimeType: string; extension: string }

// Whether an image is saved untouched or scaled down first, and as what.
// - At most MAX_NOTE_IMAGE_WIDTH wide: kept byte for byte.
// - GIFs: always kept, since re-encoding would drop any animation.
// - Wider PNGs (usually screenshots) stay PNG, as JPEG would blur text.
// - Wider JPEGs and WebPs (usually photos) become JPEG.
export function planNoteImageResize(
  width: number,
  height: number,
  mimeType: string
): ImageResizePlan {
  if (width <= MAX_NOTE_IMAGE_WIDTH || mimeType === 'image/gif') return { kind: 'keep' }

  const scaledHeight = Math.max(1, Math.round((height * MAX_NOTE_IMAGE_WIDTH) / width))
  return mimeType === 'image/png'
    ? {
        kind: 'resize',
        width: MAX_NOTE_IMAGE_WIDTH,
        height: scaledHeight,
        mimeType: 'image/png',
        extension: 'png'
      }
    : {
        kind: 'resize',
        width: MAX_NOTE_IMAGE_WIDTH,
        height: scaledHeight,
        mimeType: 'image/jpeg',
        extension: 'jpg'
      }
}

// e.g. "Lecture 3-image-4-1733150000000.jpg". deckBaseName must already be
// sanitized for Windows file names (see sanitizeFileNamePart).
export function noteImageFileName(
  deckBaseName: string,
  kind: 'snip' | 'image',
  page: number,
  uniqueSuffix: string,
  extension: string
): string {
  return `${deckBaseName}-${kind}-${page}-${uniqueSuffix}.${extension}`
}

// The main process writes whatever file name the renderer sends into the
// course's assets folder, so it checks it first: a plain file name (no
// folders, so nothing can be written outside assets/) with an image
// extension.
export function isSafeNoteImageFileName(fileName: string): boolean {
  if (fileName.length === 0 || fileName.length > 200) return false
  if (/[\\/:*?"<>|]/.test(fileName) || fileName.startsWith('.')) return false
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return false
  return ALLOWED_EXTENSIONS.has(fileName.slice(dot + 1).toLowerCase())
}
