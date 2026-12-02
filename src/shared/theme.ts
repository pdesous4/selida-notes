// The student's theme choice. 'system' follows the Windows light/dark
// setting; the other two pin the app to one theme regardless of it.
export type ThemePreference = 'system' | 'light' | 'dark'

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}
