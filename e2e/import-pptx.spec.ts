import { test, expect, type ElectronApplication } from '@playwright/test'
import { execFileSync } from 'child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseNotesDocument } from '../src/notes-format'
import { launchIsolatedApp } from './launch-app'
import { LECTURE_3, LECTURE_3_SLIDES } from './fixtures'

async function stubDialogs(
  app: ElectronApplication,
  libraryRoot: string,
  deckPath: string
): Promise<void> {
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
    { libraryRoot, deckPath }
  )
}

test('a PowerPoint deck is converted to PDF and then imported like any PDF', async () => {
  test.setTimeout(180_000)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  const pptxPath = join(tmpdir(), 'Week 5.pptx')
  await stubDialogs(app, libraryRoot, pptxPath)

  // The app registers its IPC handlers in the same tick it creates the
  // window, after an async config read. Waiting for the window first means
  // the handler below is replaced, not registered ahead of the app's own -
  // which would make the app's registration throw and skip the rest.
  const window = await app.firstWindow()

  // CI machines have neither PowerPoint nor LibreOffice, so the converter
  // itself is replaced: it records what it was asked to convert and hands
  // back an existing fixture PDF. The real conversion is covered below.
  await app.evaluate(({ ipcMain }, pdfPath) => {
    const calls: string[] = []
    ;(globalThis as { convertCalls?: string[] }).convertCalls = calls
    ipcMain.removeHandler('import:convertToPdf')
    ipcMain.handle('import:convertToPdf', async (_event, presentationPath: string) => {
      calls.push(presentationPath)
      return pdfPath
    })
  }, LECTURE_3)

  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()

  await expect(window.locator('.slide-viewer-controls')).toContainText(
    `Slide 1 of ${LECTURE_3_SLIDES.length}`,
    { timeout: 150_000 }
  )

  const convertCalls = await app.evaluate(
    () => (globalThis as { convertCalls?: string[] }).convertCalls
  )
  expect(convertCalls).toEqual([pptxPath])

  await app.close()

  // Named after the PowerPoint file, but stored and recorded as a PDF.
  const coursePath = join(libraryRoot, 'CS4451')
  const doc = parseNotesDocument(readFileSync(join(coursePath, 'Week 5.md'), 'utf-8'))
  expect(doc.deck).toBe('Week 5.pdf')
  expect(doc.slides).toHaveLength(LECTURE_3_SLIDES.length)
  expect(readdirSync(join(coursePath, 'decks'))).toEqual(['Week 5.pdf'])
})

function powerPointInstalled(): boolean {
  if (process.platform !== 'win32') return false
  try {
    execFileSync('reg', ['query', 'HKCR\\PowerPoint.Application'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

// Builds a real three-slide .pptx with PowerPoint itself (12 is
// ppLayoutBlank; 1 is msoTextOrientationHorizontal).
function writePptxWithPowerPoint(outputPath: string, slideTexts: string[]): void {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$app = New-Object -ComObject PowerPoint.Application',
    '$deck = $app.Presentations.Add(0)',
    "$texts = $env:SELIDA_TEXTS -split '\\|'",
    'for ($i = 0; $i -lt $texts.Length; $i++) {',
    '  $slide = $deck.Slides.Add($i + 1, 12)',
    '  $box = $slide.Shapes.AddTextbox(1, 50, 50, 600, 100)',
    '  $box.TextFrame.TextRange.Text = $texts[$i]',
    '}',
    '$deck.SaveAs($env:SELIDA_OUT)',
    '$deck.Close()',
    'if ($app.Presentations.Count -eq 0) { $app.Quit() }'
  ].join('\n')
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { ...process.env, SELIDA_OUT: outputPath, SELIDA_TEXTS: slideTexts.join('|') }
  })
}

test('converts a real PowerPoint file when PowerPoint is installed', async () => {
  test.skip(!powerPointInstalled(), 'Microsoft PowerPoint is not installed on this machine')
  test.setTimeout(240_000)

  const workDir = mkdtempSync(join(tmpdir(), 'selida-pptx-'))
  const pptxPath = join(workDir, 'Real Deck.pptx')
  writePptxWithPowerPoint(pptxPath, [
    'Opening slide about entropy',
    'Second slide on heat engines',
    'Closing slide with the Carnot limit'
  ])
  expect(existsSync(pptxPath)).toBe(true)

  const libraryRoot = mkdtempSync(join(tmpdir(), 'selida-e2e-'))
  const app = await launchIsolatedApp()
  await stubDialogs(app, libraryRoot, pptxPath)

  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('PHYS200')
  await window.getByRole('button', { name: 'Import slide deck' }).click()

  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of 3', {
    timeout: 200_000
  })
  await app.close()

  const coursePath = join(libraryRoot, 'PHYS200')
  const doc = parseNotesDocument(readFileSync(join(coursePath, 'Real Deck.md'), 'utf-8'))
  expect(doc.deck).toBe('Real Deck.pdf')
  expect(doc.slides).toHaveLength(3)
  // Different text on every slide should give different fingerprints -
  // proof the text survived the conversion, since updating a deck relies on it.
  expect(new Set(doc.slides.map((slide) => slide.fingerprint)).size).toBe(3)
  expect(
    readFileSync(join(coursePath, 'decks', 'Real Deck.pdf'))
      .subarray(0, 4)
      .toString()
  ).toBe('%PDF')
})
