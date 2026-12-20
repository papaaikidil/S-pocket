import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'

interface Prefs {
  theme: ThemePref
  hideBalance: boolean
}

interface PrefsApi extends Prefs {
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
    }
  } catch {
    return { theme: 'system', hideBalance: false }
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

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1B1517' : '#FFF9F3')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [prefs.theme])

  const setTheme = useCallback((theme: ThemePref) => setPrefs((p) => ({ ...p, theme })), [])
  const setHideBalance = useCallback((hideBalance: boolean) => setPrefs((p) => ({ ...p, hideBalance })), [])
  const value = useMemo(() => ({ ...prefs, setTheme, setHideBalance }), [prefs, setTheme, setHideBalance])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePrefs(): PrefsApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePrefs harus di dalam PrefsProvider')
  return v
}
