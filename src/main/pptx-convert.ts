import { execFile } from 'child_process'
import { promises as fs } from 'fs'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { pdfFileNameFor } from '../shared/presentation-file'

// Converts a PowerPoint deck to PDF with whatever the student already has
// installed - Microsoft PowerPoint first (best fidelity), then LibreOffice.
// Neither is bundled with the app. The PDF then goes through the normal
// import, so nothing else in the app needs to know the deck started as a
// .pptx.

const CONVERT_TIMEOUT_MS = 3 * 60_000

// Run through Windows PowerShell, with paths passed in environment
// variables rather than spliced into the script, so a file name with
// quotes or $ in it can't break (or inject into) the command.
// Presentations.Open(path, ReadOnly, Untitled, WithWindow) takes Office
// tri-state flags: -1 is true, 0 is false. 32 is ppSaveAsPDF. PowerPoint is
// only quit if this script started it, so a student's own open PowerPoint
// window is left alone.
export const POWERPOINT_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  '$wasRunning = [bool](Get-Process POWERPNT -ErrorAction SilentlyContinue)',
  '$app = New-Object -ComObject PowerPoint.Application',
  'try {',
  '  $deck = $app.Presentations.Open($env:SELIDA_CONVERT_IN, -1, 0, 0)',
  '  try { $deck.SaveAs($env:SELIDA_CONVERT_OUT, 32) } finally { $deck.Close() }',
  '} finally {',
  '  if (-not $wasRunning) { $app.Quit() }',
  '}'
].join('\n')

export function libreOfficeCandidates(env: NodeJS.ProcessEnv): string[] {
  const programFolders = [env['ProgramFiles'], env['ProgramFiles(x86)']].filter(
    (folder): folder is string => Boolean(folder)
  )
  return programFolders.map((folder) => join(folder, 'LibreOffice', 'program', 'soffice.exe'))
}

// A throwaway LibreOffice profile: without it, a headless conversion while
// the student has LibreOffice open hands the job to that running instance
// and exits without writing anything.
export function libreOfficeArgs(inputPath: string, outDir: string, profileDir: string): string[] {
  return [
    `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
    '--headless',
    '--convert-to',
    'pdf',
    '--outdir',
    outDir,
    inputPath
  ]
}

function run(file: string, args: string[], env?: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: CONVERT_TIMEOUT_MS, windowsHide: true, env: env ?? process.env },
      (error, _stdout, stderr) => {
        if (error) reject(new Error(stderr.trim() || error.message))
        else resolve()
      }
    )
  })
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

async function convertWithPowerPoint(inputPath: string, outputPath: string): Promise<void> {
  await run(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', POWERPOINT_SCRIPT],
    { ...process.env, SELIDA_CONVERT_IN: inputPath, SELIDA_CONVERT_OUT: outputPath }
  )
}

async function findLibreOffice(): Promise<string | null> {
  for (const candidate of libreOfficeCandidates(process.env)) {
    if (await exists(candidate)) return candidate
  }
  return null
}

// Converts into workDir, which is emptied first: only one conversion runs
// at a time, so this keeps at most one converted deck lying around in temp.
export async function convertPresentationToPdf(
  inputPath: string,
  workDir: string
): Promise<string> {
  await fs.rm(workDir, { recursive: true, force: true })
  await fs.mkdir(workDir, { recursive: true })
  const outputPath = join(workDir, pdfFileNameFor(inputPath))
  const failures: string[] = []

  if (process.platform === 'win32') {
    try {
      await convertWithPowerPoint(inputPath, outputPath)
      if (await exists(outputPath)) return outputPath
      failures.push('PowerPoint finished without writing a PDF.')
    } catch (error) {
      failures.push(`PowerPoint: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const soffice = await findLibreOffice()
  if (soffice) {
    try {
      await run(soffice, libreOfficeArgs(inputPath, workDir, join(workDir, 'lo-profile')))
      if (await exists(outputPath)) return outputPath
      failures.push('LibreOffice finished without writing a PDF.')
    } catch (error) {
      failures.push(`LibreOffice: ${error instanceof Error ? error.message : String(error)}`)
    }
  } else {
    failures.push('LibreOffice is not installed.')
  }

  throw new Error(
    "Couldn't convert this PowerPoint file to PDF. Install Microsoft PowerPoint or LibreOffice, " +
      'or save the slides as a PDF yourself and import that.\n' +
      failures.join('\n')
  )
}
