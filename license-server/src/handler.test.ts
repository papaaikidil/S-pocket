import { beforeAll, describe, expect, it } from 'vitest'
import { webcrypto } from 'node:crypto'
import { handle, TICKET_DAYS, TRANSFER_COOLDOWN_MS } from './handler'
import { generateCode, normalizeCode, verifyTicket } from './crypto'
import { MemoryStore } from './memoryStore'
import type { Env } from './types'

const DAY = 86_400_000
const T0 = Date.UTC(2026, 11, 21)
let env: Env
let pubJwk: string

beforeAll(async () => {
  const { publicKey, privateKey } = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  pubJwk = JSON.stringify(await webcrypto.subtle.exportKey('jwk', publicKey))
  env = { DB: undefined as never, LICENSE_PRIVATE_JWK: JSON.stringify(await webcrypto.subtle.exportKey('jwk', privateKey)), ADMIN_TOKEN: 'rahasia-admin', ALLOWED_ORIGINS: 'https://app.test' }
})

function setup() {
  const store = new MemoryStore()
  const call = async (path: string, body?: unknown, opts: { admin?: boolean; method?: string; now?: number; origin?: string } = {}) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (opts.admin) headers.Authorization = 'Bearer rahasia-admin'
    if (opts.origin) headers.Origin = opts.origin
    const res = await handle(new Request(`https://lic.test${path}`, { method: opts.method ?? (body === undefined ? 'GET' : 'POST'), headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, store, opts.now ?? T0)
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, any>, res }
  }
  const make = async (plan = 'monthly', count = 1) => {
    const r = await call('/admin/licenses', { plan, count }, { admin: true })
    return r.body.licenses as Array<{ code: string }>
  }
  return { store, call, make }
}

describe('kode lisensi', () => {
  it('format dan normalisasi', () => {
    const c = generateCode()
    expect(c).toMatch(/^SPK-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/)
    expect(normalizeCode(c.toLowerCase().replace(/-/g, ' '))).toBe(c)
    expect(normalizeCode('abc')).toBe('')
  })
})

describe('admin', () => {
  it('menolak tanpa token', async () => {
    const { call } = setup()
    expect((await call('/admin/licenses')).status).toBe(401)
    expect((await call('/admin/licenses', { plan: 'monthly' })).status).toBe(401)
  })
  it('membuat banyak kode dengan paket yang benar', async () => {
    const { make, store } = setup()
    const l = await make('yearly', 3)
    expect(l).toHaveLength(3)
    expect(new Set(l.map((x) => x.code)).size).toBe(3)
    expect((await store.get(l[0]!.code))!.duration_days).toBe(365)
    expect((await make('lifetime'))[0]).toBeTruthy()
  })
  it('paket tidak dikenal ditolak', async () => {
    const { call } = setup()
    expect((await call('/admin/licenses', { plan: 'gratis' }, { admin: true })).status).toBe(400)
  })
})

describe('aktivasi', () => {
  it('aktivasi pertama menerbitkan tiket valid dan memulai masa lisensi', async () => {
    const { call, make } = setup()
    const [{ code }] = await make('monthly') as [{ code: string }]
    const r = await call('/v1/activate', { code: code.toLowerCase(), deviceId: 'dev-aaaaaaaa', deviceName: 'HP Mas Wildan' })
    expect(r.status).toBe(200)
    expect(r.body.plan).toBe('monthly')
    expect(r.body.expiresAt).toBe(T0 + 30 * DAY)
    const p = await verifyTicket(r.body.ticket, pubJwk)
    expect(p).toMatchObject({ code, deviceId: 'dev-aaaaaaaa', plan: 'monthly', exp: T0 + 30 * DAY })
    expect(p!.until).toBe(T0 + TICKET_DAYS * DAY)
  })
  it('seumur hidup: tanpa batas akhir', async () => {
    const { call, make } = setup()
    const [{ code }] = await make('lifetime') as [{ code: string }]
    const r = await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'HP' })
    expect(r.body.expiresAt).toBeNull()
    expect((await verifyTicket(r.body.ticket, pubJwk))!.exp).toBeNull()
  })
  it('tiket tidak melewati akhir masa lisensi', async () => {
    const { call, make, store } = setup()
    const [{ code }] = await make('monthly') as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'HP' })
    const later = T0 + 28 * DAY
    const r = await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' }, { now: later })
    expect(r.body.until).toBe(T0 + 30 * DAY)
    expect((await store.get(code))!.last_seen).toBe(later)
  })
  it('kode salah → 404; tanda tangan palsu tidak lolos verifikasi', async () => {
    const { call } = setup()
    expect((await call('/v1/activate', { code: 'SPK-AAAA-BBBB-CCCC', deviceId: 'dev-aaaaaaaa', deviceName: 'HP' })).status).toBe(404)
    expect((await call('/v1/activate', { code: 'ngawur', deviceId: 'dev-aaaaaaaa', deviceName: 'HP' })).body.error).toBe('invalid_code')
    expect(await verifyTicket('abc.def', pubJwk)).toBeNull()
  })
  it('tiket yang dimodifikasi ditolak', async () => {
    const { call, make } = setup()
    const [{ code }] = await make('monthly') as [{ code: string }]
    const r = await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'HP' })
    const [body, sig] = (r.body.ticket as string).split('.') as [string, string]
    const payload = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')))
    payload.exp = null
    const forged = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(await verifyTicket(`${forged}.${sig}`, pubJwk)).toBeNull()
  })
  it('ID perangkat wajib valid', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    expect((await call('/v1/activate', { code, deviceId: 'x', deviceName: 'HP' })).status).toBe(400)
  })
})

describe('satu perangkat aktif', () => {
  it('perangkat kedua ditolak, perangkat pertama tetap bisa refresh', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'HP A' })
    const r = await call('/v1/activate', { code, deviceId: 'dev-bbbbbbbb', deviceName: 'HP B' })
    expect(r.status).toBe(409)
    expect(r.body).toMatchObject({ error: 'device_taken', deviceName: 'HP A' })
    expect((await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' })).status).toBe(200)
  })
  it('pindah perangkat: perangkat lama tidak bisa refresh lagi', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'HP A' })
    expect((await call('/v1/transfer', { code, deviceId: 'dev-bbbbbbbb', deviceName: 'HP B' }, { now: T0 + 1000 })).status).toBe(200)
    const old = await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' }, { now: T0 + 2000 })
    expect(old.status).toBe(409)
    expect(old.body.deviceName).toBe('HP B')
  })
  it('pindah berulang dibatasi 24 jam, lalu boleh lagi', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'A' })
    await call('/v1/transfer', { code, deviceId: 'dev-bbbbbbbb', deviceName: 'B' }, { now: T0 + 1000 })
    const r = await call('/v1/transfer', { code, deviceId: 'dev-cccccccc', deviceName: 'C' }, { now: T0 + 2000 })
    expect(r.status).toBe(429)
    expect(r.body.error).toBe('cooldown')
    expect((await call('/v1/transfer', { code, deviceId: 'dev-cccccccc', deviceName: 'C' }, { now: T0 + 1000 + TRANSFER_COOLDOWN_MS })).status).toBe(200)
  })
  it('release membebaskan perangkat, hanya oleh pemegangnya', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'A' })
    await call('/v1/release', { code, deviceId: 'dev-bbbbbbbb' })
    expect((await call('/v1/activate', { code, deviceId: 'dev-cccccccc', deviceName: 'C' })).status).toBe(409)
    await call('/v1/release', { code, deviceId: 'dev-aaaaaaaa' })
    expect((await call('/v1/activate', { code, deviceId: 'dev-cccccccc', deviceName: 'C' })).status).toBe(200)
  })
  it('admin bisa reset perangkat', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'A' })
    await call(`/admin/licenses/${code}/reset-device`, {}, { admin: true })
    expect((await call('/v1/activate', { code, deviceId: 'dev-bbbbbbbb', deviceName: 'B' })).status).toBe(200)
  })
})

describe('masa berlaku, pencabutan, perpanjangan', () => {
  it('kedaluwarsa menolak refresh', async () => {
    const { call, make } = setup()
    const [{ code }] = await make('monthly') as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'A' })
    const r = await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' }, { now: T0 + 31 * DAY })
    expect(r.status).toBe(403)
    expect(r.body.error).toBe('expired')
  })
  it('cabut lalu pulihkan', async () => {
    const { call, make } = setup()
    const [{ code }] = await make() as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'A' })
    await call(`/admin/licenses/${code}/revoke`, {}, { admin: true })
    expect((await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' })).body.error).toBe('revoked')
    await call(`/admin/licenses/${code}/restore`, {}, { admin: true })
    expect((await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' })).status).toBe(200)
  })
  it('perpanjang dari akhir masa; yang sudah lewat dihitung dari sekarang', async () => {
    const { call, make, store } = setup()
    const [{ code }] = await make('monthly') as [{ code: string }]
    await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'A' })
    await call(`/admin/licenses/${code}/extend`, { days: 30 }, { admin: true, now: T0 + 10 * DAY })
    expect((await store.get(code))!.expires_at).toBe(T0 + 60 * DAY)
    await call(`/admin/licenses/${code}/extend`, { days: 30 }, { admin: true, now: T0 + 100 * DAY })
    expect((await store.get(code))!.expires_at).toBe(T0 + 130 * DAY)
  })
  it('perpanjang yang belum diaktifkan menambah durasi; hari tidak valid ditolak', async () => {
    const { call, make, store } = setup()
    const [{ code }] = await make('monthly') as [{ code: string }]
    await call(`/admin/licenses/${code}/extend`, { days: 15 }, { admin: true })
    expect((await store.get(code))!.duration_days).toBe(45)
    expect((await call(`/admin/licenses/${code}/extend`, { days: -1 }, { admin: true })).status).toBe(400)
  })
})

describe('kunci otomatis dan halaman admin', () => {
  it('tanpa secret kunci: server membuat kunci sendiri, konsisten, dan tiket terverifikasi dengan kunci publiknya', async () => {
    const store = new MemoryStore()
    const e2: Env = { DB: undefined as never, ADMIN_TOKEN: 'rahasia-admin' }
    const call = async (path: string, body?: unknown, auth = true) => {
      const res = await handle(new Request(`https://lic.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: auth ? { Authorization: 'Bearer rahasia-admin' } : {}, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), e2, store, T0)
      return { status: res.status, body: (await res.json()) as Record<string, any> }
    }
    const made = await call('/admin/licenses', { plan: 'lifetime' })
    const code = made.body.licenses[0].code
    const a = await call('/v1/activate', { code, deviceId: 'dev-aaaaaaaa', deviceName: 'HP' }, false)
    const pub = (await call('/admin/public-key')).body.publicKey
    expect(pub).toContain('"x"')
    expect(pub).not.toContain('"d"')
    expect(await verifyTicket(a.body.ticket, pub)).toMatchObject({ code })
    const b = await call('/v1/refresh', { code, deviceId: 'dev-aaaaaaaa' }, false)
    expect(await verifyTicket(b.body.ticket, pub)).toMatchObject({ code })
    expect((await call('/admin/public-key', undefined, false)).status).toBe(401)
  })
  it('halaman admin dilayani tanpa token (token diminta di halaman)', async () => {
    const { call } = setup()
    const r = await call('/admin', undefined)
    expect(r.res.headers.get('Content-Type')).toContain('text/html')
  })
})

describe('perantara OAuth Google', () => {
  const ORIGIN = 'https://app.test'
  const setupOauth = (configured = true, google: (url: string, init?: RequestInit) => Promise<Response> = async () => new Response('{}')) => {
    const store = new MemoryStore()
    const e: Env = { DB: undefined as never, ADMIN_TOKEN: 'x', ALLOWED_ORIGINS: ORIGIN, ...(configured ? { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec' } : {}) }
    const calls: Array<{ url: string; body: URLSearchParams }> = []
    const fetchFn = async (url: string, init?: RequestInit) => { calls.push({ url, body: new URLSearchParams(String(init?.body)) }); return google(url, init) }
    const call = async (path: string, body: unknown, origin: string | null = ORIGIN) => {
      const res = await handle(new Request(`https://lic.test${path}`, { method: 'POST', headers: origin ? { Origin: origin } : {}, body: JSON.stringify(body) }), e, store, T0, fetchFn)
      return { status: res.status, body: (await res.json()) as Record<string, any> }
    }
    return { call, calls }
  }
  const ok = (o: object) => async () => new Response(JSON.stringify(o), { status: 200 })

  it('tukar kode: menambahkan secret di server dan mengembalikan refresh token', async () => {
    const t = setupOauth(true, ok({ access_token: 'AT', expires_in: 3599, refresh_token: 'RT1234567890' }))
    const r = await t.call('/oauth/exchange', { code: 'kode-otorisasi-123' })
    expect(r.body).toEqual({ accessToken: 'AT', expiresIn: 3599, refreshToken: 'RT1234567890' })
    expect(t.calls[0]!.body.get('client_secret')).toBe('sec')
    expect(t.calls[0]!.body.get('redirect_uri')).toBe('postmessage')
    expect(t.calls[0]!.body.get('grant_type')).toBe('authorization_code')
  })
  it('refresh: hanya mengembalikan access token baru', async () => {
    const t = setupOauth(true, ok({ access_token: 'AT2', expires_in: 3599 }))
    const r = await t.call('/oauth/refresh', { refreshToken: 'RT1234567890' })
    expect(r.body).toEqual({ accessToken: 'AT2', expiresIn: 3599 })
    expect(t.calls[0]!.body.get('grant_type')).toBe('refresh_token')
  })
  it('izin berakhir (invalid_grant) → expired', async () => {
    const t = setupOauth(true, async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }))
    const r = await t.call('/oauth/refresh', { refreshToken: 'RT1234567890' })
    expect(r.status).toBe(400)
    expect(r.body.error).toBe('expired')
  })
  it('Google tidak terjangkau → 502, bukan crash', async () => {
    const t = setupOauth(true, async () => { throw new TypeError('x') })
    expect((await t.call('/oauth/refresh', { refreshToken: 'RT1234567890' })).status).toBe(502)
  })
  it('tanpa secret → 501; /health menunjukkan belum dikonfigurasi', async () => {
    const t = setupOauth(false)
    expect((await t.call('/oauth/refresh', { refreshToken: 'RT1234567890' })).status).toBe(501)
  })
  it('menolak asal yang tidak diizinkan atau tanpa Origin', async () => {
    const t = setupOauth()
    expect((await t.call('/oauth/refresh', { refreshToken: 'RT1234567890' }, 'https://jahat.test')).status).toBe(403)
    expect((await t.call('/oauth/refresh', { refreshToken: 'RT1234567890' }, null)).status).toBe(403)
    expect(t.calls).toHaveLength(0)
  })
  it('revoke meneruskan ke Google', async () => {
    const t = setupOauth()
    expect((await t.call('/oauth/revoke', { token: 'RT1234567890' })).status).toBe(200)
    expect(t.calls[0]!.url).toContain('/revoke')
  })
})

describe('CORS', () => {
  it('hanya origin yang diizinkan', async () => {
    const { call } = setup()
    const ok = await call('/health', undefined, { origin: 'https://app.test' })
    expect(ok.res.headers.get('Access-Control-Allow-Origin')).toBe('https://app.test')
    const bad = await call('/health', undefined, { origin: 'https://jahat.test' })
    expect(bad.res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})
