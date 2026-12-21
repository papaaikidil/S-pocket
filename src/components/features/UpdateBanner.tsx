import { useEffect, useSyncExternalStore } from 'react'
import { RefreshCw } from 'lucide-react'
import { applyUpdate, pwa } from '../../services/pwa'
import { useToast } from '../../context/ToastContext'
import { Button } from '../ui/Button'

/** Memberi tahu aplikasi siap offline, dan menawarkan pembaruan tanpa memuat ulang sendiri. */
export function UpdateBanner() {
  const { needRefresh, offlineReady } = useSyncExternalStore(pwa.subscribe, pwa.getState, pwa.getState)
  const toast = useToast()

  useEffect(() => {
    if (!offlineReady) return
    toast('Aplikasi siap dipakai tanpa internet.', { kind: 'info' })
    pwa.dismissOfflineReady()
  }, [offlineReady, toast])

  if (!needRefresh) return null
  return (
    <div role="alert" className="fixed inset-x-0 z-[46] flex justify-center px-4 bottom-[calc(env(safe-area-inset-bottom)+92px)] lg:bottom-6">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink shadow-lg">
        <RefreshCw size={18} className="shrink-0" />
        <span className="flex-1">Versi baru tersedia. Simpan dulu isianmu, lalu muat ulang.</span>
        <Button size="sm" onClick={applyUpdate}>Muat Ulang</Button>
        <button type="button" className="px-1 text-muted" onClick={pwa.dismissUpdate} aria-label="Nanti saja">Nanti</button>
      </div>
    </div>
  )
}
