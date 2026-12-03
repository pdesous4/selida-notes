import { getLibraryRoot } from './config'
import { isInsideFolder, isSameFolder } from './inside-folder'

// Paths from the page are checked against the notes library before the
// main process reads, writes, renames or deletes anything with them. The
// page normally only ever sends paths inside the library; these checks are
// so that a compromised page (say, through a malicious slide deck and a
// future PDF.js bug) still can't reach the rest of the disk.

const OUTSIDE_LIBRARY = 'That is not in your notes library.'

// The path must be a course, deck, image or other file inside the library.
export async function assertInsideLibrary(target: unknown): Promise<string> {
  const root = await getLibraryRoot()
  if (typeof target !== 'string' || root === null || !isInsideFolder(root, target)) {
    throw new Error(OUTSIDE_LIBRARY)
  }
  return target
}

// The path must be the library folder itself.
export async function assertIsLibraryRoot(target: unknown): Promise<string> {
  const root = await getLibraryRoot()
  if (typeof target !== 'string' || root === null || !isSameFolder(root, target)) {
    throw new Error(OUTSIDE_LIBRARY)
  }
  return target
}

// The path must be a deck's notes file: a .md file inside the library.
export async function assertNotesFile(target: unknown): Promise<string> {
  return assertExtension(await assertInsideLibrary(target), ['.md'])
}

// The path must end in one of these extensions (lowercase, with the dot).
export function assertExtension(target: unknown, extensions: string[]): string {
  if (typeof target !== 'string') throw new Error('Expected a file path.')
  const lower = target.toLowerCase()
  if (!extensions.some((extension) => lower.endsWith(extension))) {
    throw new Error(`Expected a ${extensions.join(' or ')} file.`)
  }
  return target
}
