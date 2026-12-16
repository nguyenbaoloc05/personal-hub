import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { APP_STATE_KEYS, db, updateSettings } from '@/db/database'
import { DEFAULT_SETTINGS, type AppSettings, type ThemeMode } from '@/db/types'

interface ThemeContextValue {
  theme: ThemeMode
  settings: AppSettings
  setTheme: (theme: ThemeMode) => Promise<void>
  toggleTheme: () => Promise<void>
  patchSettings: (patch: Partial<AppSettings>) => Promise<void>
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function applyThemeClass(theme: ThemeMode) {
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  try {
    localStorage.setItem('pph-theme', theme)
  } catch {
    // Ignore storage quota errors
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const settingsRow = useLiveQuery(() => db.appState.get(APP_STATE_KEYS.SETTINGS), [])

  const settings: AppSettings = React.useMemo(() => {
    if (!settingsRow || typeof settingsRow.value !== 'object' || settingsRow.value === null) {
      return DEFAULT_SETTINGS
    }
    return { ...DEFAULT_SETTINGS, ...(settingsRow.value as Partial<AppSettings>) }
  }, [settingsRow])

  React.useEffect(() => {
    applyThemeClass(settings.theme)
  }, [settings.theme])

  const setTheme = React.useCallback(async (theme: ThemeMode) => {
    applyThemeClass(theme)
    await updateSettings({ theme })
  }, [])

  const toggleTheme = React.useCallback(async () => {
    const next: ThemeMode = settings.theme === 'dark' ? 'light' : 'dark'
    await setTheme(next)
  }, [settings.theme, setTheme])

  const patchSettings = React.useCallback(async (patch: Partial<AppSettings>) => {
    if (patch.theme) {
      applyThemeClass(patch.theme)
    }
    await updateSettings(patch)
  }, [])

  const value = React.useMemo(
    () => ({
      theme: settings.theme,
      settings,
      setTheme,
      toggleTheme,
      patchSettings,
    }),
    [settings, setTheme, toggleTheme, patchSettings],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider')
  }
  return ctx
}
