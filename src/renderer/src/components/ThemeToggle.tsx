import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { ThemePreference } from '../../../shared/theme'

const OPTIONS: { value: ThemePreference; label: string; Icon: LucideIcon }[] = [
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
  { value: 'system', label: 'Match Windows theme', Icon: Monitor }
]

// Three small icon buttons (Light / Dark / Match Windows). The choice is
// saved in the main process's config.json and applied there through
// nativeTheme, so the stylesheet just keeps following prefers-color-scheme.
export function ThemeToggle(): React.JSX.Element {
  // null until the saved choice has loaded, so no button looks selected
  // for a moment and then jumps.
  const [theme, setTheme] = useState<ThemePreference | null>(null)

  useEffect(() => {
    let cancelled = false
    window.api.getThemePreference().then((saved) => {
      if (!cancelled) setTheme(saved)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function choose(value: ThemePreference): void {
    setTheme(value)
    void window.api.setThemePreference(value)
  }

  return (
    <div className="theme-toggle" role="group" aria-label="Theme">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          className="theme-toggle-option"
          aria-label={label}
          title={label}
          aria-pressed={theme === value}
          onClick={() => choose(value)}
        >
          <Icon size={15} aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}
