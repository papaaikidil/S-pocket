import { DRIVE_SCOPE, GOOGLE_CLIENT_ID } from '../config'

export interface Token {
  accessToken: string
  /** epoch ms */
  expiresAt: number
}

export type AuthFailure = 'cancelled' | 'blocked' | 'failed'

export interface Auth {
  /** `interactive` harus dipanggil dari ketukan pengguna agar popup tidak diblokir browser. */
  request(interactive: boolean): Promise<Token>
  revoke(token: string): Promise<void>
}

export class AuthError extends Error {
  constructor(message: string, readonly reason: AuthFailure) {
    super(message)
  }
}

interface TokenResponse { access_token?: string; expires_in?: number | string; error?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
interface GoogleOAuth2 {
  initTokenClient(c: {
    client_id: string
    scope: string
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type?: string }) => void
  }): TokenClient
  revoke(token: string, done?: () => void): void
}
declare global {
  interface Window { google?: { accounts?: { oauth2?: GoogleOAuth2 } } }
}

let loading: Promise<GoogleOAuth2> | null = null
function loadGis(): Promise<GoogleOAuth2> {
  const ready = window.google?.accounts?.oauth2
  if (ready) return Promise.resolve(ready)
  loading ??= new Promise<GoogleOAuth2>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => {
      const o = window.google?.accounts?.oauth2
      o ? resolve(o) : reject(new Error('Layanan Google tidak tersedia.'))
    }
    s.onerror = () => {
      loading = null
      reject(new Error('Tidak bisa memuat layanan Google. Periksa koneksi internet.'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Muat skrip Google lebih awal agar popup login langsung terbuka saat diketuk (tidak diblokir browser). */
export function preloadGoogleAuth() {
  void loadGis().catch(() => undefined)
}

/** Google Identity Services (token model). Token hanya disimpan di memori oleh pemanggil, tidak pernah ke disk. */
export const googleAuth: Auth = {
  async request(interactive) {
    const oauth2 = await loadGis()
    return new Promise<Token>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: DRIVE_SCOPE,
        callback: (r) => {
          if (r.access_token) resolve({ accessToken: r.access_token, expiresAt: Date.now() + Number(r.expires_in ?? 3600) * 1000 })
          else reject(new AuthError(r.error === 'access_denied' ? 'Izin ditolak.' : 'Gagal masuk ke Google.', r.error === 'access_denied' ? 'cancelled' : 'failed'))
        },
        error_callback: (e) => {
          if (e.type === 'popup_closed') reject(new AuthError('Jendela login ditutup.', 'cancelled'))
          else if (e.type === 'popup_failed_to_open') reject(new AuthError('Popup login diblokir browser.', 'blocked'))
          else reject(new AuthError('Gagal masuk ke Google.', 'failed'))
        },
      })
      // Tanpa ketukan pengguna: coba diam-diam (tanpa pemilih akun) selama sesi Google masih ada.
      client.requestAccessToken({ prompt: interactive ? '' : 'none' })
    })
  },
  async revoke(token) {
    const oauth2 = await loadGis()
    await new Promise<void>((r) => oauth2.revoke(token, () => r()))
  },
}
