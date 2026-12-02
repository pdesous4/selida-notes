import { promises as fs } from 'fs'
import { shell } from 'electron'
import { getLibraryRoot } from './config'
import { isInsideFolder } from './inside-folder'

// "Show in Explorer" on Home: a course opens its folder; a deck's notes
// file is shown selected in its folder.
//
// The path comes from the renderer, and opening a path with its default
// app would run it if it were a program - so only folders inside the
// notes library are ever opened, and anything else is only selected in
// Explorer, never opened.
export async function showInExplorer(targetPath: string): Promise<void> {
  const libraryRoot = await getLibraryRoot()
  if (libraryRoot === null || !isInsideFolder(libraryRoot, targetPath)) {
    throw new Error('That is not in your notes library.')
  }

  const stats = await fs.stat(targetPath)
  if (stats.isDirectory()) {
    // openPath reports failure as a message rather than throwing.
    const error = await shell.openPath(targetPath)
    if (error.length > 0) throw new Error(error)
  } else {
    shell.showItemInFolder(targetPath)
  }
}
