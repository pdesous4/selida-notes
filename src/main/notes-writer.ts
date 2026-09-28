import { promises as fs } from 'fs'
import { join } from 'path'
import { writeFileAtomic } from './fs-atomic'

export async function readNotesFile(notesPath: string): Promise<string> {
  return fs.readFile(notesPath, 'utf-8')
}

export async function writeNotesFile(notesPath: string, markdown: string): Promise<void> {
  await writeFileAtomic(notesPath, Buffer.from(markdown, 'utf-8'))
}

// Returns the path relative to coursePath (e.g. "assets/foo.png"), which is
// what gets embedded in the notes markdown.
export async function saveSnipImage(
  coursePath: string,
  fileName: string,
  png: Uint8Array
): Promise<string> {
  const assetsPath = join(coursePath, 'assets')
  await fs.mkdir(assetsPath, { recursive: true })
  await writeFileAtomic(join(assetsPath, fileName), Buffer.from(png))
  return `assets/${fileName}`
}
