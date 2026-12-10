import { test, expect } from '@playwright/test'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createUserDataDir, launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// Notes saved before the snip save bug was fixed (backlog item 28) hold
// snips as text in two shapes. Opening such a deck repairs them, saves the
// fix and says so (backlog item 35).
test('opening a deck repairs snips an old version broke, oldest snip first', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const userDataDir = createUserDataDir()

  // A real import, so the library, deck and slide images are what the app
  // itself writes.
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
    { libraryRoot, deckPath: LECTURE_3 }
  )
  const firstWindow = await firstRun.firstWindow()
  await firstWindow.getByRole('button', { name: 'Choose library folder' }).click()
  await firstWindow.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await firstWindow.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(firstWindow.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await firstRun.close()

  // Break the notes the way the old code did: two snips of slide 2 reduced
  // to their alt text, and an escaped snip line on slide 3. The snip files
  // are copies of slide images, named the way snips are.
  const coursePath = join(libraryRoot, 'CS4451')
  const assets = join(coursePath, 'assets')
  const notesPath = join(
    coursePath,
    readdirSync(coursePath).find((f) => f.endsWith('.md'))!
  )
  copyFileSync(join(assets, 'Lecture 3-002.png'), join(assets, 'Lecture 3-snip-2-2000.png'))
  copyFileSync(join(assets, 'Lecture 3-002.png'), join(assets, 'Lecture 3-snip-2-1000.png'))
  copyFileSync(join(assets, 'Lecture 3-003.png'), join(assets, 'Lecture 3-snip-3-1500.png'))

  const original = readFileSync(notesPath, 'utf-8')
  const broken = original
    .replace(
      '## Slide 2\n',
      '## Slide 2\n\nsnip from slide 2\n\nThe professor said this matters.\n\nsnip from slide 2\n'
    )
    .replace(
      '## Slide 3\n',
      '## Slide 3\n\n!\\[snip from slide 3\\](assets/Lecture 3-snip-3-1500.png)\n'
    )
  expect(broken).not.toBe(original)
  writeFileSync(notesPath, broken)

  // Reopening lands on the same deck, which is when the repair runs.
  const secondRun = await launchIsolatedApp(userDataDir)
  const secondWindow = await secondRun.firstWindow()
  await expect(secondWindow.getByRole('alert')).toContainText(
    'Repaired 3 snips that an older version of Selida Notes had broken.'
  )

  const snips = secondWindow.locator('.ProseMirror img[src*="-snip-"]')
  await expect(snips).toHaveCount(3)
  const sources = await snips.evaluateAll((images) =>
    images.map((image) => decodeURIComponent((image as HTMLImageElement).src))
  )
  expect(sources[0]).toContain('Lecture 3-snip-2-1000.png')
  expect(sources[1]).toContain('Lecture 3-snip-2-2000.png')
  expect(sources[2]).toContain('Lecture 3-snip-3-1500.png')
  await expect(secondWindow.locator('.ProseMirror')).toContainText(
    'The professor said this matters.'
  )

  // Saved straight away, without anything being typed.
  const repaired = readFileSync(notesPath, 'utf-8')
  expect(repaired).toContain('![snip from slide 2](<assets/Lecture 3-snip-2-1000.png>)')
  expect(repaired).toContain('![snip from slide 2](<assets/Lecture 3-snip-2-2000.png>)')
  expect(repaired).toContain('![snip from slide 3](<assets/Lecture 3-snip-3-1500.png>)')
  expect(repaired).not.toMatch(/^snip from slide/m)
  expect(repaired).not.toContain('!\\[')
  await secondRun.close()

  // Nothing left to repair on the next open.
  const thirdRun = await launchIsolatedApp(userDataDir)
  const thirdWindow = await thirdRun.firstWindow()
  await expect(thirdWindow.locator('.ProseMirror img[src*="-snip-"]')).toHaveCount(3)
  await expect(thirdWindow.getByRole('alert')).toHaveCount(0)
  await thirdRun.close()
  expect(readFileSync(notesPath, 'utf-8')).toContain(
    '![snip from slide 2](<assets/Lecture 3-snip-2-1000.png>)'
  )
})
