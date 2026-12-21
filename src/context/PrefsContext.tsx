import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { ACCENTS, hueOf, isHex, themeVars, THEME_VAR_NAMES } from '../lib/palette'

export type ThemePref = 'light' | 'dark' | 'system'

interface Prefs {
  theme: ThemePref
  hideBalance: boolean
  /** id palet (lib/palette) atau kode warna kustom #rrggbb */
  accent: string
}

interface PrefsApi extends Prefs {
  setAccent: (a: string) => void
  setTheme: (t: ThemePref) => void
  setHideBalance: (v: boolean) => void
}

const KEY = 'spocket:prefs'
const Ctx = createContext<PrefsApi | null>(null)

function load(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>
    return {
      theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'system',
      hideBalance: raw.hideBalance === true,
      accent: typeof raw.accent === 'string' && (isHex(raw.accent) || ACCENTS.some((a) => a.id === raw.accent)) ? raw.accent : 'maroon',
    }
  } catch {
    return { theme: 'system', hideBalance: false, accent: 'maroon' }
  }
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs))
    } catch {
      /* penyimpanan tidak tersedia: preferensi berlaku selama sesi */
    }
  }, [prefs])

  useLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches)
      const root = document.documentElement
      root.classList.toggle('dark', dark)
      for (const n of THEME_VAR_NAMES) root.style.removeProperty(n)
      const hue = hueOf(prefs.accent)
      if (hue !== null) for (const [k, v] of Object.entries(themeVars(hue, dark))) root.style.setProperty(k, v)
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim() || (dark ? '#1B1517' : '#FFF9F3')
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [prefs.theme, prefs.accent])

  const setTheme = useCallback((theme: ThemePref) => setPrefs((p) => ({ ...p, theme })), [])
  const setHideBalance = useCallback((hideBalance: boolean) => setPrefs((p) => ({ ...p, hideBalance })), [])
  const setAccent = useCallback((accent: string) => setPrefs((p) => ({ ...p, accent })), [])
  const value = useMemo(() => ({ ...prefs, setTheme, setHideBalance, setAccent }), [prefs, setTheme, setHideBalance, setAccent])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePrefs(): PrefsApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePrefs harus di dalam PrefsProvider')
  return v
}
