import { promises as fs } from 'fs'
import { join } from 'path'
import { writeFileAtomic } from './fs-atomic'
import { isSafeNoteImageFileName } from '../shared/note-image-file'

export async function readNotesFile(notesPath: string): Promise<string> {
  return fs.readFile(notesPath, 'utf-8')
}

export async function writeNotesFile(notesPath: string, markdown: string): Promise<void> {
  await writeFileAtomic(notesPath, Buffer.from(markdown, 'utf-8'))
}

// Saves an image embedded in the notes - a snip, or an image pasted or
// dropped into the notes - into the course's assets folder. Returns the
// path relative to coursePath (e.g. "assets/foo.png"), which is what gets
// embedded in the notes markdown.
export async function saveNoteImage(
  coursePath: string,
  fileName: string,
  bytes: Uint8Array
): Promise<string> {
  // The name comes from the renderer, so make sure it can't point outside
  // assets/ or be anything but an image.
  if (!isSafeNoteImageFileName(fileName)) {
    throw new Error(`Not an allowed image file name: ${fileName}`)
  }
  const assetsPath = join(coursePath, 'assets')
  await fs.mkdir(assetsPath, { recursive: true })
  await writeFileAtomic(join(assetsPath, fileName), Buffer.from(bytes))
  return `assets/${fileName}`
}
