import { describe, expect, it } from 'vitest'
import { join } from 'path'
import { libreOfficeArgs, libreOfficeCandidates, POWERPOINT_SCRIPT } from './pptx-convert'

describe('libreOfficeCandidates', () => {
  it('looks in both Program Files folders', () => {
    expect(
      libreOfficeCandidates({
        ProgramFiles: 'C:\\Program Files',
        'ProgramFiles(x86)': 'C:\\Program Files (x86)'
      })
    ).toEqual([
      join('C:\\Program Files', 'LibreOffice', 'program', 'soffice.exe'),
      join('C:\\Program Files (x86)', 'LibreOffice', 'program', 'soffice.exe')
    ])
  })

  it('skips folders that are not set', () => {
    expect(libreOfficeCandidates({})).toEqual([])
  })
})

describe('libreOfficeArgs', () => {
  it('converts headlessly into the output folder with its own profile', () => {
    const args = libreOfficeArgs('C:\\in\\Week 3.pptx', 'C:\\out', 'C:\\out\\lo-profile')
    expect(args[0]).toMatch(/^-env:UserInstallation=file:\/\/\//)
    expect(args.slice(1)).toEqual([
      '--headless',
      '--convert-to',
      'pdf',
      '--outdir',
      'C:\\out',
      'C:\\in\\Week 3.pptx'
    ])
  })
})

describe('POWERPOINT_SCRIPT', () => {
  it('reads paths from the environment instead of embedding them', () => {
    expect(POWERPOINT_SCRIPT).toContain('$env:SELIDA_CONVERT_IN')
    expect(POWERPOINT_SCRIPT).toContain('$env:SELIDA_CONVERT_OUT')
  })
})
