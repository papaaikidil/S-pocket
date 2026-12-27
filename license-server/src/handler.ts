import { generateCode, generateKeyPair, normalizeCode, safeEqual, signTicket } from './crypto'
import { adminPage } from './adminPage'
import { PLAN_DAYS, type Env, type LicenseRow, type Plan, type Store, type TicketPayload } from './types'

const DAY = 86_400_000
/** Berapa lama tiket berlaku tanpa internet (masa tenggang offline). */
export const TICKET_DAYS = 7
/** Jeda minimal antar pemindahan perangkat. */
export const TRANSFER_COOLDOWN_MS = DAY
/** Jeda minimal antar pemindahan perangkat lewat login Google. */
export const LOGIN_COOLDOWN_MS = 60 * 60_000

type Json = Record<string, unknown>

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Json = {}) {
    super(message)
  }
}

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin')
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const h: Record<string, string> = { Vary: 'Origin' }
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    h['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
    h['Access-Control-Max-Age'] = '86400'
  }
  return h
}

function json(body: Json, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } })
}

async function readBody(req: Request): Promise<Json> {
  try {
    const b = (await req.json()) as unknown
    return b && typeof b === 'object' ? (b as Json) : {}
  } catch {
    return {}
  }
}

function str(v: unknown, min: number, max: number, label: string): string {
  if (typeof v !== 'string' || v.length < min || v.length > max) throw new HttpError(400, 'bad_request', `${label} tidak valid.`)
  return v
}

/** Kunci tanda tangan: dari secret bila ada, selain itu dibuat sekali dan disimpan di D1 (tidak pernah keluar dari Cloudflare). */
async function signingKeys(env: Env, store: Store): Promise<{ privateJwk: string; publicJwk: string | null }> {
  if (env.LICENSE_PRIVATE_JWK) return { privateJwk: env.LICENSE_PRIVATE_JWK, publicJwk: null }
  let prv = await store.getSetting('signing_private')
  if (!prv) {
    const k = await generateKeyPair()
    await store.addSetting('signing_private', k.privateJwk)
    await store.addSetting('signing_public', k.publicJwk)
    prv = await store.getSetting('signing_private')
  }
  return { privateJwk: prv!, publicJwk: await store.getSetting('signing_public') }
}

async function issue(row: LicenseRow, deviceId: string, env: Env, store: Store, now: number): Promise<Json> {
  const until = Math.min(now + TICKET_DAYS * DAY, row.expires_at ?? Infinity)
  const payload: TicketPayload = { v: 1, code: row.code, deviceId, plan: row.plan, exp: row.expires_at, iat: now, until }
  return { ticket: await signTicket(payload, (await signingKeys(env, store)).privateJwk), plan: row.plan, expiresAt: row.expires_at, until, code: row.code, email: row.email }
}

type Kind = 'activate' | 'refresh' | 'transfer'

async function claim(kind: Kind, body: Json, env: Env, store: Store, now: number): Promise<Json> {
  const code = normalizeCode(typeof body.code === 'string' ? body.code : '')
  const deviceId = str(body.deviceId, 8, 64, 'ID perangkat')
  const deviceName = kind === 'refresh' ? null : str(body.deviceName ?? 'Perangkat', 1, 60, 'Nama perangkat')
  if (!code) throw new HttpError(404, 'invalid_code', 'Kode lisensi tidak valid. Periksa lagi penulisannya.')

  const row = await store.get(code)
  if (!row) throw new HttpError(404, 'invalid_code', 'Kode lisensi tidak ditemukan.')
  if (row.status === 'revoked') throw new HttpError(403, 'revoked', 'Lisensi ini dinonaktifkan. Hubungi penjual.')
  if (row.expires_at !== null && row.expires_at <= now) throw new HttpError(403, 'expired', 'Masa lisensi sudah habis.', { expiresAt: row.expires_at })

  const patch: Partial<Omit<LicenseRow, 'code'>> = { last_seen: now }
  if (row.device_id !== deviceId) {
    // Perangkat lain memegang lisensi ini (atau belum ada yang memegang).
    if (kind === 'refresh') throw new HttpError(409, 'device_taken', 'Lisensi ini sedang dipakai di perangkat lain.', { deviceName: row.device_name })
    if (row.device_id && kind === 'activate') throw new HttpError(409, 'device_taken', 'Lisensi ini sedang dipakai di perangkat lain.', { deviceName: row.device_name })
    if (row.device_id && row.last_transfer_at && now - row.last_transfer_at < TRANSFER_COOLDOWN_MS) {
      throw new HttpError(429, 'cooldown', 'Lisensi baru saja dipindahkan. Coba lagi dalam 24 jam, atau hubungi penjual.', { retryAt: row.last_transfer_at + TRANSFER_COOLDOWN_MS })
    }
    patch.device_id = deviceId
    patch.device_name = deviceName
    if (row.device_id) patch.last_transfer_at = now
  }
  if (row.activated_at === null) {
    patch.activated_at = now
    patch.expires_at = row.duration_days === null ? null : now + row.duration_days * DAY
  }
  await store.update(code, patch)
  return issue({ ...row, ...patch }, deviceId, env, store, now)
}

/** Alamat email terverifikasi milik pemegang token akses Google (scope openid email). */
async function googleEmail(token: string, fetchFn: FetchFn): Promise<string> {
  let res: Response
  try {
    res = await fetchFn('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    throw new HttpError(502, 'upstream', 'Tidak bisa menghubungi Google. Coba lagi.')
  }
  const d = (await res.json().catch(() => ({}))) as { email?: string; email_verified?: boolean | string }
  if (!res.ok || !d.email || (d.email_verified !== true && d.email_verified !== 'true')) throw new HttpError(401, 'bad_login', 'Login Google tidak valid. Coba masuk lagi.')
  return d.email.trim().toLowerCase()
}

/** Login dengan Google: lisensi dicari lewat email. Kode (opsional) dipasangkan ke email ini bila belum dipakai orang lain. */
async function login(body: Json, store: Store, env: Env, now: number, fetchFn: FetchFn): Promise<Json> {
  const email = await googleEmail(str(body.accessToken, 10, 4096, 'Token'), fetchFn)
  const deviceId = str(body.deviceId, 8, 64, 'ID perangkat')
  const deviceName = str(body.deviceName ?? 'Perangkat', 1, 60, 'Nama perangkat')
  const code = normalizeCode(typeof body.code === 'string' ? body.code : '')

  let row = await store.getByEmail(email)
  if (code) {
    const byCode = await store.get(code)
    if (!byCode) throw new HttpError(404, 'invalid_code', 'Kode lisensi tidak ditemukan.')
    if (byCode.email && byCode.email !== email) throw new HttpError(409, 'code_used', 'Kode ini sudah dipakai oleh akun Google lain.')
    if (!byCode.email) {
      await store.update(code, { email })
      byCode.email = email
    }
    // Kode yang baru dimasukkan menggantikan lisensi lama milik email ini (mis. perpanjang).
    row = byCode
  }
  if (!row) throw new HttpError(404, 'no_license', `Akun ${email} belum punya lisensi. Hubungi penjual, atau masukkan kode lisensi.`, { email })
  if (row.status === 'revoked') throw new HttpError(403, 'revoked', 'Lisensi ini dinonaktifkan. Hubungi penjual.')
  if (row.expires_at !== null && row.expires_at <= now) throw new HttpError(403, 'expired', 'Masa lisensi sudah habis.', { expiresAt: row.expires_at })

  const patch: Partial<Omit<LicenseRow, 'code'>> = { last_seen: now }
  if (row.device_id !== deviceId) {
    if (row.device_id && row.last_transfer_at && now - row.last_transfer_at < LOGIN_COOLDOWN_MS)
      throw new HttpError(429, 'cooldown', 'Lisensi baru saja dipindahkan ke perangkat lain. Coba lagi dalam 1 jam, atau hubungi penjual.', { retryAt: row.last_transfer_at + LOGIN_COOLDOWN_MS })
    patch.device_id = deviceId
    patch.device_name = deviceName
    if (row.device_id) patch.last_transfer_at = now
  }
  if (row.activated_at === null) {
    patch.activated_at = now
    patch.expires_at = row.duration_days === null ? null : now + row.duration_days * DAY
  }
  await store.update(row.code, patch)
  return issue({ ...row, ...patch }, deviceId, env, store, now)
}

async function release(body: Json, store: Store): Promise<Json> {
  const code = normalizeCode(typeof body.code === 'string' ? body.code : '')
  const deviceId = str(body.deviceId, 8, 64, 'ID perangkat')
  const row = code ? await store.get(code) : null
  if (!row) throw new HttpError(404, 'invalid_code', 'Kode lisensi tidak ditemukan.')
  if (row.device_id === deviceId) await store.update(code, { device_id: null, device_name: null })
  return { ok: true }
}

async function admin(req: Request, url: URL, env: Env, store: Store, now: number): Promise<Json> {
  const auth = req.headers.get('Authorization') ?? ''
  if (!env.ADMIN_TOKEN || !(await safeEqual(auth, `Bearer ${env.ADMIN_TOKEN}`))) throw new HttpError(401, 'unauthorized', 'Tidak berwenang.')
  const parts = url.pathname.split('/').filter(Boolean) // ['admin','licenses',code?,action?]

  if (parts[1] !== 'licenses') throw new HttpError(404, 'not_found', 'Tidak ditemukan.')
  if (parts.length === 2) {
    if (req.method === 'GET') return { licenses: await store.list(500) }
    if (req.method === 'POST') {
      const b = await readBody(req)
      const plan = b.plan as Plan
      if (!(plan in PLAN_DAYS)) throw new HttpError(400, 'bad_request', 'Paket harus monthly, yearly, atau lifetime.')
      const note = typeof b.note === 'string' ? b.note.slice(0, 120) : null
      const email = typeof b.email === 'string' && b.email.trim() ? b.email.trim().toLowerCase().slice(0, 120) : null
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'bad_request', 'Email tidak valid.')
      const count = email ? 1 : Math.min(Math.max(Number(b.count ?? 1) || 1, 1), 50)
      const rows: LicenseRow[] = Array.from({ length: count }, () => ({
        code: generateCode(), plan, status: 'active', duration_days: PLAN_DAYS[plan], created_at: now,
        activated_at: null, expires_at: null, device_id: null, device_name: null, last_seen: null, last_transfer_at: null, note, email,
      }))
      await store.insert(rows)
      return { licenses: rows }
    }
  }
  const code = normalizeCode(parts[2] ?? '')
  const row = code ? await store.get(code) : null
  if (!row) throw new HttpError(404, 'invalid_code', 'Kode tidak ditemukan.')
  if (req.method === 'GET' && parts.length === 3) return { license: row }
  if (req.method !== 'POST') throw new HttpError(405, 'method', 'Metode tidak didukung.')

  switch (parts[3]) {
    case 'revoke': await store.update(code, { status: 'revoked' }); break
    case 'restore': await store.update(code, { status: 'active' }); break
    case 'reset-device': await store.update(code, { device_id: null, device_name: null, last_transfer_at: null }); break
    case 'extend': {
      const days = Number((await readBody(req)).days)
      if (!Number.isInteger(days) || days < 1 || days > 3650) throw new HttpError(400, 'bad_request', 'Jumlah hari tidak valid (1-3650).')
      if (row.expires_at === null && row.activated_at !== null) throw new HttpError(400, 'bad_request', 'Lisensi seumur hidup tidak perlu diperpanjang.')
      // Belum diaktifkan: tambah durasi. Sudah aktif: tambah dari akhir masa (atau dari sekarang bila sudah lewat).
      if (row.activated_at === null) await store.update(code, { duration_days: (row.duration_days ?? 0) + days })
      else await store.update(code, { expires_at: Math.max(row.expires_at!, now) + days * DAY })
      break
    }
    default: throw new HttpError(404, 'not_found', 'Tidak ditemukan.')
  }
  return { license: await store.get(code) }
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Perantara OAuth Google. Client Secret hanya ada di sini; token pengguna TIDAK disimpan,
 * hanya diteruskan ke perangkat pengguna (refresh token disimpan di perangkat itu sendiri).
 */
async function oauth(kind: 'exchange' | 'refresh' | 'revoke', body: Json, env: Env, fetchFn: FetchFn): Promise<Json> {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new HttpError(501, 'not_configured', 'Login jangka panjang belum diaktifkan di server.')
  if (kind === 'revoke') {
    const token = str(body.token, 10, 4096, 'Token')
    await fetchFn('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) }).catch(() => undefined)
    return { ok: true }
  }
  const form = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET })
  if (kind === 'exchange') {
    form.set('grant_type', 'authorization_code')
    form.set('code', str(body.code, 10, 4096, 'Kode'))
    form.set('redirect_uri', 'postmessage')
  } else {
    form.set('grant_type', 'refresh_token')
    form.set('refresh_token', str(body.refreshToken, 10, 4096, 'Token'))
  }
  let res: Response
  try {
    res = await fetchFn('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
  } catch {
    throw new HttpError(502, 'upstream', 'Tidak bisa menghubungi Google. Coba lagi.')
  }
  const d = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string; scope?: string }
  if (!res.ok || !d.access_token) {
    // invalid_grant = izin dicabut atau kedaluwarsa: pengguna harus masuk ulang.
    if (d.error === 'invalid_grant') throw new HttpError(400, 'expired', 'Izin Google berakhir. Masuk ulang diperlukan.')
    throw new HttpError(502, 'upstream', 'Google menolak permintaan login.')
  }
  return { accessToken: d.access_token, expiresIn: d.expires_in ?? 3600, ...(d.refresh_token ? { refreshToken: d.refresh_token } : {}) }
}

export async function handle(req: Request, env: Env, store: Store, now = Date.now(), fetchFn: FetchFn = (i, o) => fetch(i, o)): Promise<Response> {
  const cors = corsHeaders(req, env)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  const url = new URL(req.url)
  try {
    if (url.pathname === '/health') return json({ ok: true, adminConfigured: !!env.ADMIN_TOKEN, adminTokenLength: (env.ADMIN_TOKEN ?? '').length, oauthConfigured: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) }, 200, cors)
    if (url.pathname === '/' || url.pathname === '/admin') return new Response(adminPage, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' } })
    if (url.pathname === '/admin/public-key' && req.method === 'GET') {
      const a = req.headers.get('Authorization') ?? ''
      if (!env.ADMIN_TOKEN || !(await safeEqual(a, `Bearer ${env.ADMIN_TOKEN}`))) throw new HttpError(401, 'unauthorized', 'Tidak berwenang.')
      const k = await signingKeys(env, store)
      return json({ publicKey: k.publicJwk }, 200, cors)
    }
    if (url.pathname.startsWith('/admin/')) return json(await admin(req, url, env, store, now), 200, cors)
    if (req.method !== 'POST') throw new HttpError(405, 'method', 'Metode tidak didukung.')
    const body = await readBody(req)
    if (url.pathname.startsWith('/oauth/')) {
      // Hanya dari aplikasi kita (browser selalu menyertakan Origin pada permintaan lintas-situs).
      const origin = req.headers.get('Origin')
      if (!origin || !('Access-Control-Allow-Origin' in cors)) throw new HttpError(403, 'forbidden', 'Asal permintaan tidak diizinkan.')
      const kind = url.pathname.slice('/oauth/'.length)
      if (kind === 'exchange' || kind === 'refresh' || kind === 'revoke') return json(await oauth(kind, body, env, fetchFn), 200, cors)
      throw new HttpError(404, 'not_found', 'Tidak ditemukan.')
    }
    switch (url.pathname) {
      case '/v1/activate': return json(await claim('activate', body, env, store, now), 200, cors)
      case '/v1/refresh': return json(await claim('refresh', body, env, store, now), 200, cors)
      case '/v1/transfer': return json(await claim('transfer', body, env, store, now), 200, cors)
      case '/v1/login': return json(await login(body, store, env, now, fetchFn), 200, cors)
      case '/v1/release': return json(await release(body, store), 200, cors)
      default: throw new HttpError(404, 'not_found', 'Tidak ditemukan.')
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, message: e.message, ...e.extra }, e.status, cors)
    return json({ error: 'server', message: 'Terjadi kesalahan di server.' }, 500, cors)
  }
}
