import { registerSW } from 'virtual:pwa-register'

export interface PwaState { needRefresh: boolean; offlineReady: boolean }

let state: PwaState = { needRefresh: false, offlineReady: false }
const listeners = new Set<() => void>()
const set = (p: Partial<PwaState>) => {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

export const pwa = {
  getState: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l)
    return () => { listeners.delete(l) }
  },
  dismissUpdate: () => set({ needRefresh: false }),
  dismissOfflineReady: () => set({ offlineReady: false }),
}

let update: ((reload?: boolean) => Promise<void>) | null = null

/** Daftarkan service worker (hanya build produksi). Versi baru menunggu persetujuan pengguna. */
export function initPwa() {
  if (!('serviceWorker' in navigator)) return
  update = registerSW({
    onNeedRefresh: () => set({ needRefresh: true }),
    onOfflineReady: () => set({ offlineReady: true }),
    onRegisterError: (e) => console.error('Service worker gagal didaftarkan:', e),
  })
}

export const applyUpdate = () => void update?.(true)
