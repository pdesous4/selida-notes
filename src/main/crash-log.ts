import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'

// A simple append-only log for failures that happen outside the normal
// flow - an uncaught exception, an unhandled promise rejection, or the
// renderer process itself crashing - which otherwise leave no trace once
// the window is gone or the process has gone on without them.
const MAX_LOG_BYTES = 2 * 1024 * 1024

function crashLogPath(): string {
  return join(app.getPath('userData'), 'crash.log')
}

// Keeps at most one rotated backup (crash.log.1) - this is a diagnostic
// trail for an app nobody else operates, not a long-term audit log, so a
// single backup is enough to avoid an unbounded file without adding real
// rotation machinery.
async function rotateIfNeeded(path: string): Promise<void> {
  try {
    const stats = await fs.stat(path)
    if (stats.size < MAX_LOG_BYTES) return
    await fs.rename(path, `${path}.1`)
  } catch {
    // No existing log yet - nothing to rotate.
  }
}

export async function appendCrashLog(message: string): Promise<void> {
  const path = crashLogPath()
  try {
    await rotateIfNeeded(path)
    await fs.appendFile(path, `[${new Date().toISOString()}] ${message}\n`, 'utf-8')
  } catch {
    // Logging is best-effort - if even this fails (e.g. disk full), there's
    // nothing more we can safely do from inside a crash handler.
  }
}

export function crashLogFilePath(): string {
  return crashLogPath()
}
