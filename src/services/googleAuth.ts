import { DRIVE_SCOPE, GOOGLE_CLIENT_ID, OAUTH_API } from '../config'

export interface Token {
  accessToken: string
  /** epoch ms */
  expiresAt: number
}

export type AuthFailure = 'cancelled' | 'blocked' | 'failed' | 'expired'

export interface Auth {
  /**
   * interactive=false TIDAK PERNAH membuka jendela Google: hanya memperbarui izin yang sudah tersimpan di perangkat,
   * dan melempar AuthError('expired') bila perlu masuk ulang. interactive=true harus dari ketukan pengguna.
   */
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
interface CodeClient { requestCode(): void }
interface GoogleOAuth2 {
  initTokenClient(c: {
    client_id: string
    scope: string
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type?: string }) => void
  }): TokenClient
  initCodeClient(c: {
    client_id: string
    scope: string
    ux_mode: 'popup'
    callback: (r: { code?: string; error?: string }) => void
    error_callback?: (e: { type?: string }) => void
  }): CodeClient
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
  void googleAuth.configured()
}

/** Cadangan bila server belum mengaktifkan login jangka panjang: token model (berlaku ±1 jam, tanpa izin jangka panjang). */
const tokenModelAuth: Auth = {
  async request(interactive) {
    // Jendela Google hanya boleh dibuka atas ketukan pengguna.
    if (!interactive) throw new AuthError('Perlu masuk ulang.', 'expired')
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
      client.requestAccessToken({ prompt: '' })
    })
  },
  async revoke(token) {
    const oauth2 = await loadGis()
    await new Promise<void>((r) => oauth2.revoke(token, () => r()))
  },
}


/* ---------------- Login jangka panjang (authorization code + refresh token) ---------------- */

interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export interface CodeAuthDeps {
  apiBase: string
  store?: KV
  fetchFn?: typeof fetch
  now?: () => number
  /** Membuka jendela Google dan mengembalikan kode otorisasi. */
  requestCode: () => Promise<string>
  /** Dipakai bila server belum dikonfigurasi untuk login jangka panjang. */
  fallback: Auth
}

const RT_KEY = 'spocket:gauth'

class ApiFailure extends Error {
  constructor(message: string, readonly code: string, readonly status: number) {
    super(message)
  }
}

/**
 * Izin jangka panjang (refresh token) disimpan di perangkat ini saja; server hanya menukar/menyegarkan token
 * (Client Secret ada di server) dan tidak menyimpan apa pun. Memperbarui izin tidak membuka jendela apa pun.
 */
export function createCodeAuth(d: CodeAuthDeps): Auth & { configured(): Promise<boolean> } {
  const f = d.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const now = d.now ?? Date.now
  const read = () => { try { return d.store?.getItem(RT_KEY) ?? null } catch { return null } }
  const write = (v: string | null) => { try { if (v === null) d.store?.removeItem(RT_KEY); else d.store?.setItem(RT_KEY, v) } catch { /* abaikan */ } }

  const post = async (path: string, body: unknown): Promise<Record<string, any>> => {
    let res: Response
    try {
      res = await f(`${d.apiBase}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    } catch {
      // Bukan AuthError: pemanggil memperlakukannya sebagai "tidak ada internet", bukan "perlu masuk ulang".
      throw new TypeError('Tidak bisa terhubung ke server. Periksa koneksi internet.')
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, any>
    if (!res.ok) throw new ApiFailure(String(data.message ?? 'Server menolak permintaan.'), String(data.error ?? 'server'), res.status)
    return data
  }
  const toToken = (r: Record<string, any>): Token => ({ accessToken: String(r.accessToken), expiresAt: now() + Number(r.expiresIn ?? 3600) * 1000 })

  let cfg: Promise<boolean> | null = null
  const configured = () => (cfg ??= (async () => {
    try {
      const res = await f(`${d.apiBase}/health`)
      const j = (await res.json()) as { oauthConfigured?: boolean }
      return !!j.oauthConfigured
    } catch {
      cfg = null
      return false
    }
  })())

  return {
    configured,
    async request(interactive) {
      const rt = read()
      if (rt) {
        try {
          return toToken(await post('/oauth/refresh', { refreshToken: rt }))
        } catch (e) {
          if (e instanceof ApiFailure && e.code === 'expired') write(null)
          else if (e instanceof ApiFailure) throw new Error(e.message)
          else throw e
        }
      }
      if (!interactive) throw new AuthError('Perlu masuk ulang.', 'expired')
      if (!(await configured())) return d.fallback.request(true)
      const code = await d.requestCode()
      try {
        const r = await post('/oauth/exchange', { code })
        if (typeof r.refreshToken === 'string') write(r.refreshToken)
        return toToken(r)
      } catch (e) {
        if (e instanceof ApiFailure) throw new AuthError(e.message, 'failed')
        throw e
      }
    },
    async revoke(accessToken) {
      const rt = read()
      write(null)
      if (rt) await post('/oauth/revoke', { token: rt }).catch(() => undefined)
      else if (accessToken) await d.fallback.revoke(accessToken)
    },
  }
}

function requestGoogleCode(): Promise<string> {
  return loadGis().then(
    (oauth2) =>
      new Promise<string>((resolve, reject) => {
        const client = oauth2.initCodeClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: DRIVE_SCOPE,
          ux_mode: 'popup',
          callback: (r) => (r.code ? resolve(r.code) : reject(new AuthError(r.error === 'access_denied' ? 'Izin ditolak.' : 'Gagal masuk ke Google.', r.error === 'access_denied' ? 'cancelled' : 'failed'))),
          error_callback: (e) => {
            if (e.type === 'popup_closed') reject(new AuthError('Jendela login ditutup.', 'cancelled'))
            else if (e.type === 'popup_failed_to_open') reject(new AuthError('Popup login diblokir browser.', 'blocked'))
            else reject(new AuthError('Gagal masuk ke Google.', 'failed'))
          },
        })
        client.requestCode()
      }),
  )
}

const kv = (() => {
  try {
    localStorage.getItem('x')
    return localStorage
  } catch {
    return undefined
  }
})()

export const googleAuth = createCodeAuth({ apiBase: OAUTH_API, ...(kv ? { store: kv } : {}), requestCode: requestGoogleCode, fallback: tokenModelAuth })

/** Masuk untuk lisensi: hanya identitas (openid + email), tanpa izin ke Drive. Token berlaku sebentar dan dikirim ke server lisensi untuk diverifikasi. */
export async function requestIdentityToken(): Promise<string> {
  const oauth2 = await loadGis()
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email',
      callback: (r) => {
        if (r.access_token) resolve(r.access_token)
        else reject(new AuthError(r.error === 'access_denied' ? 'Izin ditolak.' : 'Gagal masuk ke Google.', r.error === 'access_denied' ? 'cancelled' : 'failed'))
      },
      error_callback: (e) => {
        if (e.type === 'popup_closed') reject(new AuthError('Jendela login ditutup.', 'cancelled'))
        else if (e.type === 'popup_failed_to_open') reject(new AuthError('Popup login diblokir browser.', 'blocked'))
        else reject(new AuthError('Gagal masuk ke Google.', 'failed'))
      },
    })
    client.requestAccessToken({ prompt: 'select_account' })
  })
}
