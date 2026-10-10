import { app } from 'electron'
import { join } from 'path'
import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import { writeFileAtomic } from './fs-atomic'

// A recovery snapshot is a lightweight, frequent backup of a deck's notes,
// separate from the real notes file and its 1.5s debounce - it exists so a
// true crash (not a normal close, which always flushes the real file first)
// loses at most a couple hundred milliseconds of typing instead of
// whatever was left unsaved since the last real write. Kept in userData,
// keyed by a hash of the deck's absolute notes path, rather than as a
// sibling file next to the .md file: the course folder's rename/delete
// logic (library-writer.ts) only ever has to think about the real file and
// its assets, not an extra file that would need to move or get cleaned up
// alongside it.
function recoveryDir(): string {
  return join(app.getPath('userData'), 'recovery')
}

function recoveryPath(notesPath: string): string {
  const key = createHash('sha256').update(notesPath).digest('hex').slice(0, 16)
  return join(recoveryDir(), `${key}.md`)
}

export async function writeRecoverySnapshot(notesPath: string, markdown: string): Promise<void> {
  await fs.mkdir(recoveryDir(), { recursive: true })
  await writeFileAtomic(recoveryPath(notesPath), Buffer.from(markdown, 'utf-8'))
}

// Returns null if there's no snapshot for this deck - the common case,
// since a real save always clears its deck's snapshot right after writing
// (see saveNow in App.tsx), so one only still exists here if the last
// session ended without that ever happening.
export async function readRecoverySnapshot(notesPath: string): Promise<string | null> {
  try {
    return await fs.readFile(recoveryPath(notesPath), 'utf-8')
  } catch {
    return null
  }
}

export async function clearRecoverySnapshot(notesPath: string): Promise<void> {
  try {
    await fs.unlink(recoveryPath(notesPath))
  } catch {
    // Already gone - nothing to clear.
  }
}
