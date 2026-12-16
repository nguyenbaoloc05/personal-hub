import * as React from 'react'
import { DARK_THEMES, normalizeThemeMode, THEME_MODES, type ThemeMode } from '@/db/types'

export interface ThemeOptionMeta {
  id: ThemeMode
  label: string
  shortLabel: string
  description: string
  vibeTag: string
  swatches: [string, string, string] // [bg-page, accent-primary, accent-secondary]
  sidebarHex: string
  cardHex: string
  isDark: boolean
  isSerifHeading?: boolean
  isSoftRadius?: boolean
}

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'engineer-dark',
    label: 'Engineer Dark',
    shortLabel: 'Engineer',
    vibeTag: 'Dev / Systems',
    description: 'Nền tối obsidian #09090B sắc nét, điểm nhấn Emerald & Cyan chuẩn kỹ sư.',
    swatches: ['#09090B', '#10B981', '#06B6D4'],
    sidebarHex: '#111114',
    cardHex: '#121216',
    isDark: true,
  },
  {
    id: 'academic-paper',
    label: 'Academic Paper',
    shortLabel: 'Paper',
    vibeTag: 'Nghiên cứu / Đọc sâu',
    description: 'Giấy kem ấm #FAF7F2, tiêu đề Serif Newsreader thanh lịch, Burgundy & Amber.',
    swatches: ['#FAF7F2', '#9F1239', '#B45309'],
    sidebarHex: '#F3EFE6',
    cardHex: '#FFFFFF',
    isDark: false,
    isSerifHeading: true,
  },
  {
    id: 'botanical-lab',
    label: 'Botanical Lab',
    shortLabel: 'Botanical',
    vibeTag: 'Sinh học / Tập trung dịu',
    description: 'Nền xanh sương #F3F7F4 sạch dịu mắt, điểm nhấn Forest & Teal tự nhiên.',
    swatches: ['#F3F7F4', '#15803D', '#0D9488'],
    sidebarHex: '#E8F1EB',
    cardHex: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'blossom-lavender',
    label: 'Blossom Lavender',
    shortLabel: 'Blossom',
    vibeTag: 'Sáng tạo / Mềm mại',
    description: 'Hồng tím phấn dịu #FDF7FA, bo góc mềm 2xl, điểm nhấn Rose & Lavender.',
    swatches: ['#FDF7FA', '#DB2777', '#8B5CF6'],
    sidebarHex: '#F8EEF5',
    cardHex: '#FFFFFF',
    isDark: false,
    isSoftRadius: true,
  },
  {
    id: 'oceanic-pro',
    label: 'Oceanic Pro',
    shortLabel: 'Oceanic',
    vibeTag: 'Kinh doanh / Hiện đại',
    description: 'Trắng lạnh tinh gọn #F4F7FB, trung tính chuyên nghiệp, Cobalt & Sky.',
    swatches: ['#F4F7FB', '#2563EB', '#0EA5E9'],
    sidebarHex: '#E9F0F9',
    cardHex: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'midnight-glow',
    label: 'Midnight Glow',
    shortLabel: 'Midnight',
    vibeTag: 'Làm đêm / Đậm cá tính',
    description: 'Tím than sâu #0F1021 giàu chiều sâu, điểm nhấn Violet & Coral nổi bật.',
    swatches: ['#0F1021', '#A855F7', '#F43F5E'],
    sidebarHex: '#161830',
    cardHex: '#1B1E3B',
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
  if (DARK_THEMES.has(theme)) {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  const themeMeta = THEME_OPTIONS.find((t) => t.id === theme)
  const metaTag = document.querySelector('meta[name="theme-color"]')
  if (metaTag && themeMeta) {
    metaTag.setAttribute('content', themeMeta.swatches[0])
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
