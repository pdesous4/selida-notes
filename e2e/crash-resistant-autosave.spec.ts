import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createUserDataDir, launchIsolatedApp } from './launch-app'

const REAL_DECK = 'C:\\Users\\Patrick\\Documents\\CS4451\\Lecture 3.pdf'

test('typing survives a hard crash via the recovery snapshot, once restored', async () => {
  test.setTimeout(180_000)

  const userDataDir = createUserDataDir()
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const firstRun = await launchIsolatedApp(userDataDir)

  await firstRun.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return call === 1
          ? { canceled: false, filePaths: [libraryRoot] }
          : { canceled: false, filePaths: [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: REAL_DECK }
  )

  const firstWindow = await firstRun.firstWindow()
  await firstWindow.getByRole('button', { name: 'Choose library folder' }).click()
  await firstWindow.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await firstWindow.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(firstWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await firstWindow.locator('#slide-section-1 .slide-section-notes').click()
  await firstWindow.keyboard.type('lost without the recovery snapshot')

  // Give the recovery snapshot's short debounce (400ms) time to fire,
  // while staying well under the real save's 1.5s debounce - this crash
  // is specifically simulating the gap the real save hasn't caught up to
  // yet.
  await firstWindow.waitForTimeout(700)

  // A genuine crash, not a normal close: killing the process outright
  // skips the close handler's flush entirely, unlike app.close(). Fired
  // without awaiting its response, since the process dies before one can
  // ever be sent back.
  firstRun.evaluate(() => process.exit(1)).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 1500))

  const secondRun = await launchIsolatedApp(userDataDir)
  const secondWindow = await secondRun.firstWindow()
  await expect(secondWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 30_000
  })

  const prompt = secondWindow.getByRole('alertdialog', { name: 'Restore unsaved changes' })
  await expect(prompt).toBeVisible()
  await prompt.getByRole('button', { name: 'Restore' }).click()
  await expect(prompt).toHaveCount(0)
  await expect(secondWindow.locator('#slide-section-1 .slide-section-notes')).toContainText(
    'lost without the recovery snapshot'
  )

  await secondRun.close()

  // Restoring already flushed it to the real file (not left to the normal
  // debounce) - confirm from disk, independent of anything still in memory.
  const notesPath = join(libraryRoot, 'CS4451', 'Lecture 3.md')
  const savedMarkdown = readFileSync(notesPath, 'utf-8')
  expect(savedMarkdown).toContain('lost without the recovery snapshot')

  // And the snapshot itself is gone, so reopening a third time prompts for
  // nothing - restoring doesn't leave a stale recovery file behind to keep
  // re-asking about.
  const thirdRun = await launchIsolatedApp(userDataDir)
  const thirdWindow = await thirdRun.firstWindow()
  await expect(thirdWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 30_000
  })
  await expect(
    thirdWindow.getByRole('alertdialog', { name: 'Restore unsaved changes' })
  ).toHaveCount(0)

  await thirdRun.close()
})

test('discarding a recovery snapshot keeps the last real save instead', async () => {
  test.setTimeout(180_000)

  const userDataDir = createUserDataDir()
  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const firstRun = await launchIsolatedApp(userDataDir)

  await firstRun.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return call === 1
          ? { canceled: false, filePaths: [libraryRoot] }
          : { canceled: false, filePaths: [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: REAL_DECK }
  )

  const firstWindow = await firstRun.firstWindow()
  await firstWindow.getByRole('button', { name: 'Choose library folder' }).click()
  await firstWindow.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await firstWindow.getByRole('button', { name: 'Import PDF deck' }).click()
  await expect(firstWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })

  await firstWindow.locator('#slide-section-1 .slide-section-notes').click()
  await firstWindow.keyboard.type('the real save')
  // Past both debounces this time, so this part is already in the real file.
  await firstWindow.waitForTimeout(1800)
  await firstWindow.keyboard.type(' plus a bit more that should be discarded')
  // Past only the recovery snapshot's debounce, not the real save's.
  await firstWindow.waitForTimeout(700)

  firstRun.evaluate(() => process.exit(1)).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 1500))

  const secondRun = await launchIsolatedApp(userDataDir)
  const secondWindow = await secondRun.firstWindow()
  await expect(secondWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 30_000
  })

  const prompt = secondWindow.getByRole('alertdialog', { name: 'Restore unsaved changes' })
  await expect(prompt).toBeVisible()
  await prompt.getByRole('button', { name: 'Discard' }).click()
  await expect(prompt).toHaveCount(0)

  const notes1 = secondWindow.locator('#slide-section-1 .slide-section-notes')
  await expect(notes1).toContainText('the real save')
  await expect(notes1).not.toContainText('plus a bit more')

  await secondRun.close()
})
