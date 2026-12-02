import { describe, expect, it } from 'vitest'
import { isNewerVersion, isUpdateCheckDue, updateFromLatestRelease } from './version-check'

const releaseUrl = (tag: string): string =>
  `https://github.com/pdesous4/selida-notes/releases/tag/${tag}`

describe('isNewerVersion', () => {
  it('compares major, minor and patch numerically', () => {
    expect(isNewerVersion('0.2.0', '0.1.0')).toBe(true)
    expect(isNewerVersion('0.1.10', '0.1.9')).toBe(true)
    expect(isNewerVersion('1.0.0', '0.9.9')).toBe(true)
    expect(isNewerVersion('0.1.0', '0.1.0')).toBe(false)
    expect(isNewerVersion('0.1.0', '0.2.0')).toBe(false)
  })

  it('accepts a leading v', () => {
    expect(isNewerVersion('v0.2.0', '0.1.0')).toBe(true)
  })

  it('never offers a pre-release or an unreadable version', () => {
    expect(isNewerVersion('0.3.0-beta.1', '0.1.0')).toBe(false)
    expect(isNewerVersion('latest', '0.1.0')).toBe(false)
    expect(isNewerVersion('0.2', '0.1.0')).toBe(false)
  })
})

describe('updateFromLatestRelease', () => {
  it('offers a newer release', () => {
    expect(
      updateFromLatestRelease({ tag_name: 'v0.2.0', html_url: releaseUrl('v0.2.0') }, '0.1.0')
    ).toEqual({ version: '0.2.0', url: releaseUrl('v0.2.0') })
  })

  it('offers nothing when already up to date', () => {
    expect(
      updateFromLatestRelease({ tag_name: 'v0.1.0', html_url: releaseUrl('v0.1.0') }, '0.1.0')
    ).toBeNull()
  })

  it('ignores a link that points anywhere but this repository', () => {
    expect(
      updateFromLatestRelease(
        { tag_name: 'v9.0.0', html_url: 'https://example.com/selida-notes/releases/tag/v9.0.0' },
        '0.1.0'
      )
    ).toBeNull()
    expect(
      updateFromLatestRelease(
        { tag_name: 'v9.0.0', html_url: 'https://github.com/someone-else/selida-notes/releases/' },
        '0.1.0'
      )
    ).toBeNull()
  })

  it('ignores a response that is not a release', () => {
    expect(updateFromLatestRelease(null, '0.1.0')).toBeNull()
    expect(updateFromLatestRelease({ message: 'Not Found' }, '0.1.0')).toBeNull()
    expect(updateFromLatestRelease('v9.0.0', '0.1.0')).toBeNull()
  })
})

describe('isUpdateCheckDue', () => {
  const day = 24 * 60 * 60 * 1000
  it('checks the first time, then at most once a day', () => {
    expect(isUpdateCheckDue(undefined, 1000)).toBe(true)
    expect(isUpdateCheckDue(1000, 1000 + day - 1)).toBe(false)
    expect(isUpdateCheckDue(1000, 1000 + day)).toBe(true)
  })

  it('checks again if the clock has gone backwards', () => {
    expect(isUpdateCheckDue(5 * day, day)).toBe(true)
  })
})
