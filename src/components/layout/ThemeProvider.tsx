import * as React from 'react'
import { normalizeThemeMode, THEME_MODES, type ThemeMode } from '@/db/types'

export interface ThemeOptionMeta {
  id: ThemeMode
  label: string
  shortLabel: string
  description: string
  swatches: [string, string, string] // [bg, card, accent]
  isDark: boolean
}

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'minimal-calm',
    label: 'Minimal Calm',
    shortLabel: 'Calm',
    description: 'Nền sáng dịu #F8FAFC, thẻ trắng viền mảnh, thoáng mắt cho sử dụng hằng ngày.',
    swatches: ['#F8FAFC', '#FFFFFF', '#3B82F6'],
    isDark: false,
  },
  {
    id: 'engineer-dark',
    label: 'Engineer Dark',
    shortLabel: 'Engineer',
    description: 'Nền tối sâu #09090B sắc nét kiểu Command Center, nhấn mạnh font monospace.',
    swatches: ['#09090B', '#111114', '#6366F1'],
    isDark: true,
  },
  {
    id: 'midnight-nord',
    label: 'Midnight Nord',
    shortLabel: 'Nord',
    description: 'Nền xanh xám dịu #1E293B với điểm nhấn pastel mềm mắt, tương phản vừa phải.',
    swatches: ['#1E293B', '#253347', '#93C5FD'],
    isDark: true,
  },
]

interface ThemeContextValue {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  cycleTheme: () => ThemeMode
  syncThemeFromRemote: (theme: ThemeMode) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function readInitialTheme(): ThemeMode {
  try {
    return normalizeThemeMode(localStorage.getItem('pph-theme'))
  } catch {
    return 'engineer-dark'
  }
}

function applyThemeToDocument(theme: ThemeMode) {
  const root = document.documentElement
  root.dataset.theme = theme
  if (theme === 'minimal-calm') {
    root.classList.remove('dark')
  } else {
    root.classList.add('dark')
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
    applyThemeToDocument(theme)
  }, [theme])

  const setTheme = React.useCallback((next: ThemeMode) => {
    const normalized = normalizeThemeMode(next)
    setThemeState(normalized)
    applyThemeToDocument(normalized)
  }, [])

  const cycleTheme = React.useCallback((): ThemeMode => {
    const idx = THEME_MODES.indexOf(theme)
    const next = THEME_MODES[(idx + 1) % THEME_MODES.length] ?? 'engineer-dark'
    setThemeState(next)
    applyThemeToDocument(next)
    return next
  }, [theme])

  const syncThemeFromRemote = React.useCallback((remoteTheme: ThemeMode) => {
    const normalized = normalizeThemeMode(remoteTheme)
    setThemeState(normalized)
    applyThemeToDocument(normalized)
  }, [])

  const value = React.useMemo(
    () => ({
      theme,
      setTheme,
      cycleTheme,
      syncThemeFromRemote,
    }),
    [theme, setTheme, cycleTheme, syncThemeFromRemote],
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
