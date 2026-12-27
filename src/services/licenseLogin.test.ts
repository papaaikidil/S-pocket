import { beforeAll, describe, expect, it } from 'vitest'
import { handle } from '../../license-server/src/handler'
import { MemoryStore } from '../../license-server/src/memoryStore'
import type { Env } from '../../license-server/src/types'
import { LicenseManager } from './license'

let env: Env
let pub: string
beforeAll(async () => {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  pub = JSON.stringify(await crypto.subtle.exportKey('jwk', k.publicKey))
  env = { DB: undefined as never, LICENSE_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey)), ADMIN_TOKEN: 'adm' }
})

describe('LicenseManager.login (Google)', () => {
  it('masuk dengan email berlisensi, tersimpan, dan bisa diperbarui tanpa login ulang', async () => {
    const server = new MemoryStore()
    const t = Date.UTC(2026, 11, 27)
    const google = (async () => new Response(JSON.stringify({ email: 'Budi@gmail.com', email_verified: true }))) as unknown as typeof fetch
    await handle(new Request('https://l.test/admin/licenses', { method: 'POST', headers: { Authorization: 'Bearer adm' }, body: JSON.stringify({ plan: 'yearly', email: 'budi@gmail.com' }) }), env, server, t)
    const kv = new Map<string, string>()
    const store = { getItem: (k: string) => kv.get(k) ?? null, setItem: (k: string, v: string) => void kv.set(k, v), removeItem: (k: string) => void kv.delete(k) }
    const fetchFn = (async (url: string, init?: RequestInit) => handle(new Request(url, init), env, server, t, google)) as unknown as typeof fetch
    const m = new LicenseManager({ apiUrl: 'https://l.test', publicKey: pub, store, fetchFn, now: () => t, deviceName: () => 'HP', newId: () => 'dev-hp-00000' })
    await m.start()
    expect(m.getState().status).toBe('unlicensed')
    expect(await m.login('tokentokentoken')).toBe(true)
    expect(m.getState().status).toBe('active')
    expect(m.getState().email).toBe('budi@gmail.com')
    await m.refresh()
    expect(m.getState().status).toBe('active')
    const m2 = new LicenseManager({ apiUrl: 'https://l.test', publicKey: pub, store, fetchFn, now: () => t, newId: () => 'dev-hp-00000' })
    await m2.start()
    expect(m2.getState().email).toBe('budi@gmail.com')
  })
  it('akun tanpa lisensi menampilkan pesan', async () => {
    const google = (async () => new Response(JSON.stringify({ email: 'x@gmail.com', email_verified: true }))) as unknown as typeof fetch
    const fetchFn = (async (url: string, init?: RequestInit) => handle(new Request(url, init), env, new MemoryStore(), Date.now(), google)) as unknown as typeof fetch
    const m = new LicenseManager({ apiUrl: 'https://l.test', publicKey: pub, fetchFn, newId: () => 'dev-hp-00000' })
    await m.start()
    expect(await m.login('tokentokentoken')).toBe(false)
    expect(m.getState().error).toMatch(/belum punya lisensi/)
  })
})
