import { beforeAll, describe, expect, it } from 'vitest'
import { webcrypto } from 'node:crypto'
import { handle, LOGIN_COOLDOWN_MS } from './handler'
import { verifyTicket } from './crypto'
import { MemoryStore } from './memoryStore'
import type { Env } from './types'

const T0 = Date.UTC(2026, 11, 27)
let env: Env
let pub: string
beforeAll(async () => {
  const k = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  pub = JSON.stringify(await webcrypto.subtle.exportKey('jwk', k.publicKey))
  env = { DB: undefined as never, LICENSE_PRIVATE_JWK: JSON.stringify(await webcrypto.subtle.exportKey('jwk', k.privateKey)), ADMIN_TOKEN: 'adm', ALLOWED_ORIGINS: 'https://app.test' }
})

const google = (email: string, verified = true): typeof fetch => (async () => new Response(JSON.stringify({ email, email_verified: verified }), { status: 200 })) as never

function setup() {
  const store = new MemoryStore()
  const admin = async (body: unknown) => {
    const r = await handle(new Request('https://l.test/admin/licenses', { method: 'POST', headers: { Authorization: 'Bearer adm', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env, store, T0)
    return (await r.json()) as Record<string, any>
  }
  const login = async (email: string, extra: Record<string, unknown> = {}, now = T0, verified = true) => {
    const r = await handle(new Request('https://l.test/v1/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessToken: 'tokentokentoken', deviceId: 'device-aaaa', deviceName: 'HP', ...extra }) }), env, store, now, google(email, verified))
    return { status: r.status, body: (await r.json()) as Record<string, any> }
  }
  return { store, admin, login }
}

describe('login Google', () => {
  it('lisensi atas email: login mengaktifkan dan menerbitkan tiket', async () => {
    const { admin, login } = setup()
    await admin({ plan: 'monthly', email: 'Budi@Gmail.com' })
    const r = await login('budi@gmail.com')
    expect(r.status).toBe(200)
    const p = await verifyTicket(r.body.ticket, pub)
    expect(p?.plan).toBe('monthly')
    expect(r.body.email).toBe('budi@gmail.com')
    expect(r.body.expiresAt).toBe(T0 + 30 * 86_400_000)
  })
  it('email tanpa lisensi ditolak, kecuali memasukkan kode (dipasangkan ke email)', async () => {
    const { admin, login } = setup()
    expect((await login('x@gmail.com')).body.error).toBe('no_license')
    const code = (await admin({ plan: 'lifetime' })).licenses[0].code as string
    expect((await login('x@gmail.com', { code })).status).toBe(200)
    expect((await login('x@gmail.com')).status).toBe(200) // kini cukup email
    expect((await login('lain@gmail.com', { code })).body.error).toBe('code_used')
  })
  it('email belum terverifikasi ditolak', async () => {
    const { admin, login } = setup()
    await admin({ plan: 'lifetime', email: 'a@gmail.com' })
    expect((await login('a@gmail.com', {}, T0, false)).status).toBe(401)
  })
  it('pindah perangkat lewat login memakai jeda 1 jam', async () => {
    const { admin, login } = setup()
    await admin({ plan: 'lifetime', email: 'a@gmail.com' })
    expect((await login('a@gmail.com')).status).toBe(200)
    expect((await login('a@gmail.com', { deviceId: 'device-bbbb' }, T0 + 1000)).status).toBe(200)
    expect((await login('a@gmail.com', { deviceId: 'device-cccc' }, T0 + 2000)).body.error).toBe('cooldown')
    expect((await login('a@gmail.com', { deviceId: 'device-cccc' }, T0 + 1000 + LOGIN_COOLDOWN_MS)).status).toBe(200)
  })
  it('dicabut / habis ditolak', async () => {
    const { admin, login, store } = setup()
    const c = (await admin({ plan: 'monthly', email: 'a@gmail.com' })).licenses[0].code as string
    await store.update(c, { status: 'revoked' })
    expect((await login('a@gmail.com')).body.error).toBe('revoked')
    await store.update(c, { status: 'active', activated_at: T0 - 99 * 86_400_000, expires_at: T0 - 1 })
    expect((await login('a@gmail.com')).body.error).toBe('expired')
  })
})
