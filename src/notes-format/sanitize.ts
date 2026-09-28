// eslint-disable-next-line no-control-regex -- control characters are genuinely forbidden in Windows file names
const FORBIDDEN_CHARS = /[<>:"/\\|?*\x00-\x1f]/g
const TRAILING_DOTS_AND_SPACES = /[. ]+$/

const RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9'
])

// Sanitizes one path segment (a course name, slide title, etc.), not a full
// path - callers join segments themselves.
export function sanitizeFileNamePart(input: string): string {
  let result = input.replace(FORBIDDEN_CHARS, '_').trim()
  result = result.replace(TRAILING_DOTS_AND_SPACES, '')

  if (result.length === 0) {
    result = '_'
  }
  if (RESERVED_NAMES.has(result.toUpperCase())) {
    result = `_${result}`
  }

  return result
}
