import { test, expect, type ElectronApplication } from '@playwright/test'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

type ShellCall = [kind: 'open' | 'show', path: string]

// Explorer can't be checked from a test, so record what the app asks
// Electron's shell to open or reveal instead of letting it happen.
async function recordShellCalls(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const calls: ShellCall[] = []
    ;(globalThis as { shellCalls?: ShellCall[] }).shellCalls = calls
    shell.openPath = async (path: string) => {
      calls.push(['open', path])
      return ''
    }
    shell.showItemInFolder = (path: string) => {
      calls.push(['show', path])
    }
  })
}

async function shellCalls(app: ElectronApplication): Promise<ShellCall[]> {
  return app.evaluate(() => (globalThis as { shellCalls?: ShellCall[] }).shellCalls ?? [])
}

test('Home can show a course folder or a deck file in Explorer, and nothing outside the library', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return call === 1
          ? { canceled: false, filePaths: [libraryRoot] }
          : { canceled: false, filePaths: [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: LECTURE_3 }
  )
  await recordShellCalls(app)

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.getByRole('button', { name: 'Home' }).click()

  const coursePath = join(libraryRoot, 'CS4451')

  // A course opens its folder.
  await window.getByRole('button', { name: 'Show CS4451 in Explorer' }).click()
  await expect.poll(() => shellCalls(app)).toEqual([['open', coursePath]])

  // A deck shows its notes file, selected in the course folder.
  await window.getByRole('button', { name: 'CS4451', exact: true }).click()
  await window.getByRole('button', { name: 'Show Lecture 3 in Explorer' }).click()
  await expect
    .poll(() => shellCalls(app))
    .toEqual([
      ['open', coursePath],
      ['show', join(coursePath, 'Lecture 3.md')]
    ])

  // A path outside the library is refused before anything is opened, even
  // if the renderer asks for it directly.
  const outside = join(tmpdir(), 'not-in-library.exe')
  const refusal = await window.evaluate(async (path) => {
    try {
      await window.api.showInExplorer(path)
      return 'opened'
    } catch (error) {
      return String(error)
    }
  }, outside)
  expect(refusal).toContain('not in your notes library')
  expect(await shellCalls(app)).toHaveLength(2)

  await app.close()
})
