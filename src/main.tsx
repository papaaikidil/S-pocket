import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { PrefsProvider } from './context/PrefsContext'
import { ToastProvider } from './context/ToastContext'
import { UiProvider } from './components/features/UiProvider'
import { repository } from './services/repository'
import { driveSync } from './services/sync'
import { initPwa } from './services/pwa'

// Catatan: sengaja tanpa <StrictMode> karena pengelola tombol Back pada jendela
// (Overlay) memakai history API yang tidak aman dijalankan dua kali.
await repository.init()
driveSync.start()
initPwa()
window.addEventListener('online', () => driveSync.onOnline())
// Token Google habis tiap ±1 jam. Ketukan apa pun (gerakan pengguna) dipakai untuk memperbarui diam-diam.
// Gunakan pointerup (bukan pointerdown): pada layar sentuh hanya pointerup/click yang dihitung sebagai gerakan pengguna oleh browser.
window.addEventListener('pointerup', () => void driveSync.resume(false), { passive: true })

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <PrefsProvider>
      <ToastProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <UiProvider>
            <App />
          </UiProvider>
        </BrowserRouter>
      </ToastProvider>
    </PrefsProvider>
  </ErrorBoundary>,
)
