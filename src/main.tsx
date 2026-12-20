import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { PrefsProvider } from './context/PrefsContext'
import { ToastProvider } from './context/ToastContext'
import { UiProvider } from './components/features/UiProvider'
import { repository } from './services/repository'

// Catatan: sengaja tanpa <StrictMode> karena pengelola tombol Back pada jendela
// (Overlay) memakai history API yang tidak aman dijalankan dua kali.
await repository.init()

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <PrefsProvider>
      <ToastProvider>
        <BrowserRouter>
          <UiProvider>
            <App />
          </UiProvider>
        </BrowserRouter>
      </ToastProvider>
    </PrefsProvider>
  </ErrorBoundary>,
)
