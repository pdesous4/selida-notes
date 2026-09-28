import { promises as fs } from 'fs'
import { writeFileAtomic } from './fs-atomic'

export async function readNotesFile(notesPath: string): Promise<string> {
  return fs.readFile(notesPath, 'utf-8')
}

export async function writeNotesFile(notesPath: string, markdown: string): Promise<void> {
  await writeFileAtomic(notesPath, Buffer.from(markdown, 'utf-8'))
}
