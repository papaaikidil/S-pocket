import { beforeAll, describe, expect, it } from 'vitest'
const webcrypto = globalThis.crypto
import { handle } from '../../license-server/src/handler'
import { MemoryStore } from '../../license-server/src/memoryStore'
import type { Env } from '../../license-server/src/types'
import { LicenseManager, type KeyValueStore } from './license'
import { MemoryRepository } from './memoryRepository'

const DAY = 86_400_000
let env: Env
let pub: string

beforeAll(async () => {
  const k = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  pub = JSON.stringify(await webcrypto.subtle.exportKey('jwk', k.publicKey))
  env = { DB: undefined as never, LICENSE_PRIVATE_JWK: JSON.stringify(await webcrypto.subtle.exportKey('jwk', k.privateKey)), ADMIN_TOKEN: 'adm' }
})

function world() {
  const server = new MemoryStore()
  const clock = { t: Date.UTC(2026, 11, 21) }
  const net = { up: true }
  const fetchFn = (async (url: string, init?: RequestInit) => {
    if (!net.up) throw new TypeError('offline')
    return handle(new Request(url, init), env, server, clock.t)
  }) as unknown as typeof fetch
  const mkStore = (): KeyValueStore & { m: Map<string, string> } => {
    const m = new Map<string, string>()
    return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
  }
  const device = (name = 'HP', store = mkStore()) => ({
    store,
    mgr: () => new LicenseManager({ apiUrl: 'https://lic.test', publicKey: pub, store, fetchFn, now: () => clock.t, deviceName: () => name, newId: () => `dev-${name}-0000` }),
  })
  const makeCode = async (plan = 'monthly') => {
    const r = await handle(new Request('https://lic.test/admin/licenses', { method: 'POST', headers: { Authorization: 'Bearer adm' }, body: JSON.stringify({ plan }) }), env, server, clock.t)
    return ((await r.json()) as { licenses: Array<{ code: string }> }).licenses[0]!.code
  }
  const admin = (path: string, body: unknown = {}) => handle(new Request(`https://lic.test/admin/licenses/${path}`, { method: 'POST', headers: { Authorization: 'Bearer adm' }, body: JSON.stringify(body) }), env, server, clock.t)
  return { clock, net, device, makeCode, admin, server }
}

describe('LicenseManager', () => {
  it('tanpa server/kunci: lisensi tidak diberlakukan', async () => {
    const m = new LicenseManager({ apiUrl: '', publicKey: '' })
    await m.start()
    expect(m.getState().status).toBe('off')
    expect(m.canWrite()).toBe(true)
  })

  it('awalnya perlu kode; kode salah ditolak dengan pesan', async () => {
    const w = world()
    const m = w.device().mgr()
    await m.start()
    expect(m.getState().status).toBe('unlicensed')
    expect(m.canWrite()).toBe(false)
    expect(await m.activate('ngawur')).toBe(false)
    expect(m.getState().error).toMatch(/tidak valid/i)
    expect(await m.activate('SPK-AAAA-BBBB-CCCC')).toBe(false)
    expect(m.getState().error).toMatch(/tidak ditemukan/i)
  })

  it('aktivasi berhasil, dan tetap aktif setelah dibuka ulang tanpa internet', async () => {
    const w = world()
    const code = await w.makeCode('monthly')
    const dev = w.device()
    const m = dev.mgr()
    await m.start()
    expect(await m.activate(code.toLowerCase())).toBe(true)
    expect(m.getState()).toMatchObject({ status: 'active', plan: 'monthly' })
    w.net.up = false
    w.clock.t += 3 * DAY
    const m2 = dev.mgr()
    await m2.start()
    expect(m2.getState().status).toBe('active')
    expect(m2.canWrite()).toBe(true)
  })

  it('offline lebih dari 7 hari: terkunci baca-saja, pulih setelah online', async () => {
    const w = world()
    const code = await w.makeCode('yearly')
    const dev = w.device()
    const m = dev.mgr()
    await m.start()
    await m.activate(code)
    w.net.up = false
    w.clock.t += 8 * DAY
    const m2 = dev.mgr()
    await m2.start()
    expect(m2.getState()).toMatchObject({ status: 'locked', reason: 'offline' })
    expect(m2.writeBlockMessage()).toMatch(/dilihat dan diunduh/)
    w.net.up = true
    await m2.maybeRefresh(true)
    expect(m2.getState().status).toBe('active')
  })

  it('lisensi habis → terkunci; setelah diperpanjang admin → pulih', async () => {
    const w = world()
    const code = await w.makeCode('monthly')
    const dev = w.device()
    const m = dev.mgr()
    await m.start()
    await m.activate(code)
    w.clock.t += 31 * DAY
    await m.maybeRefresh()
    expect(m.getState()).toMatchObject({ status: 'locked', reason: 'expired' })
    await w.admin(`${code}/extend`, { days: 30 })
    await m.refresh()
    expect(m.getState().status).toBe('active')
  })

  it('dicabut → terkunci dan tetap terkunci walau dibuka ulang offline', async () => {
    const w = world()
    const code = await w.makeCode()
    const dev = w.device()
    const m = dev.mgr()
    await m.start()
    await m.activate(code)
    await w.admin(`${code}/revoke`)
    await m.refresh()
    expect(m.getState()).toMatchObject({ status: 'locked', reason: 'revoked' })
    w.net.up = false
    const m2 = dev.mgr()
    await m2.start()
    expect(m2.getState()).toMatchObject({ status: 'locked', reason: 'revoked' })
  })

  it('perangkat kedua: ditawari pindah; perangkat lama terkunci saat refresh', async () => {
    const w = world()
    const code = await w.makeCode()
    const a = w.device('HP-A').mgr()
    const b = w.device('HP-B').mgr()
    await a.start(); await b.start()
    await a.activate(code)
    expect(await b.activate(code)).toBe(false)
    expect(b.getState().offerTransfer).toMatchObject({ takenBy: 'HP-A' })
    expect(await b.activate(code, 'transfer')).toBe(true)
    expect(b.getState().status).toBe('active')
    await a.refresh()
    expect(a.getState()).toMatchObject({ status: 'locked', reason: 'device-taken', takenBy: 'HP-B' })
  })

  it('jam perangkat dimundurkan → terkunci', async () => {
    const w = world()
    const code = await w.makeCode()
    const dev = w.device()
    const m = dev.mgr()
    await m.start()
    await m.activate(code)
    w.clock.t += 3 * DAY
    await dev.mgr().start() // mencatat waktu terakhir
    w.net.up = false
    w.clock.t -= 2 * DAY
    const m2 = dev.mgr()
    await m2.start()
    expect(m2.getState()).toMatchObject({ status: 'locked', reason: 'clock' })
  })

  it('tiket tersimpan yang dipalsukan → kembali minta kode', async () => {
    const w = world()
    const code = await w.makeCode('monthly')
    const dev = w.device()
    const m = dev.mgr()
    await m.start()
    await m.activate(code)
    const rec = JSON.parse(dev.store.m.get('spocket:license')!)
    const [body, sig] = rec.ticket.split('.')
    const p = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')))
    p.exp = null
    rec.ticket = `${btoa(JSON.stringify(p)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.${sig}`
    dev.store.m.set('spocket:license', JSON.stringify(rec))
    const m2 = dev.mgr()
    await m2.start()
    expect(m2.getState().status).toBe('unlicensed')
  })

  it('tiket dari perangkat lain (salin penyimpanan) tidak berlaku', async () => {
    const w = world()
    const code = await w.makeCode()
    const a = w.device('HP-A')
    const m = a.mgr()
    await m.start()
    await m.activate(code)
    const b = w.device('HP-B')
    b.store.m.set('spocket:license', a.store.m.get('spocket:license')!)
    const mb = b.mgr()
    await mb.start()
    expect(mb.getState().status).toBe('unlicensed')
  })

  it('lepas dari perangkat membebaskan kode untuk perangkat lain', async () => {
    const w = world()
    const code = await w.makeCode()
    const a = w.device('HP-A').mgr()
    const b = w.device('HP-B').mgr()
    await a.start(); await b.start()
    await a.activate(code)
    expect(await a.release()).toBe(true)
    expect(a.getState().status).toBe('unlicensed')
    expect(await b.activate(code)).toBe(true)
  })

  it('gagal jaringan saat aktivasi menampilkan pesan, bukan crash', async () => {
    const w = world()
    const code = await w.makeCode()
    const m = w.device().mgr()
    await m.start()
    w.net.up = false
    expect(await m.activate(code)).toBe(false)
    expect(m.getState().error).toMatch(/internet/)
  })

  it('repository menolak perubahan saat terkunci, tetapi ekspor tetap jalan', async () => {
    const w = world()
    const code = await w.makeCode('monthly')
    const m = w.device().mgr()
    await m.start()
    await m.activate(code)
    const repo = new MemoryRepository()
    repo.writeGuard = () => m.writeBlockMessage()
    const base = repo.getState().transactions.length
    const wallet = repo.getState().wallets[0]!
    const cat = repo.getState().categories.find((c) => c.type === 'expense')!
    const input = { type: 'expense' as const, amount: 1000, date: '2026-12-21', note: '', walletId: wallet.id, categoryId: cat.id }
    expect(() => repo.addTransaction(input)).not.toThrow()
    w.clock.t += 31 * DAY
    await m.maybeRefresh()
    const errors: string[] = []
    repo.subscribeErrors((e) => errors.push(e))
    expect(() => repo.addTransaction(input)).toThrow(/Masa lisensi habis/)
    expect(errors).toHaveLength(1)
    expect(repo.getState().transactions).toHaveLength(base + 1)
    expect(() => repo.exportData()).not.toThrow()
  })
})
