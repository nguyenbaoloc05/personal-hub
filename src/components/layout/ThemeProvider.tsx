import * as React from 'react'
import type { ThemeMode } from '@/db/types'

interface ThemeContextValue {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
  syncThemeFromRemote: (theme: ThemeMode) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('pph-theme')
    if (saved === 'light') return 'light'
  } catch {
    // Ignore storage access errors
  }
  return 'dark'
}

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
  const [theme, setThemeState] = React.useState<ThemeMode>(() => readInitialTheme())

  React.useEffect(() => {
    applyThemeClass(theme)
  }, [theme])

  const setTheme = React.useCallback((next: ThemeMode) => {
    setThemeState(next)
    applyThemeClass(next)
  }, [])

  const toggleTheme = React.useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark'
      applyThemeClass(next)
      return next
    })
  }, [])

  const syncThemeFromRemote = React.useCallback((remoteTheme: ThemeMode) => {
    setThemeState(remoteTheme)
    applyThemeClass(remoteTheme)
  }, [])

  const value = React.useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      syncThemeFromRemote,
    }),
    [theme, setTheme, toggleTheme, syncThemeFromRemote],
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
