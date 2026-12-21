import { describe, expect, it, vi } from 'vitest'
import { AuthError, createCodeAuth, type Auth } from './googleAuth'

const mem = () => {
  const m = new Map<string, string>()
  return { m, store: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } }
}
const res = (status: number, body: object) => new Response(JSON.stringify(body), { status })
const fallback = (): Auth => ({ request: vi.fn(async () => ({ accessToken: 'legacy', expiresAt: 1 })), revoke: vi.fn(async () => undefined) })

describe('login jangka panjang (code flow)', () => {
  it('login pertama: tukar kode, simpan refresh token; berikutnya refresh TANPA membuka jendela', async () => {
    const { m, store } = mem()
    const requestCode = vi.fn(async () => 'kode-dari-google')
    const fetchFn = vi.fn(async (url: string) => {
      if (url.endsWith('/health')) return res(200, { ok: true, oauthConfigured: true })
      if (url.endsWith('/oauth/exchange')) return res(200, { accessToken: 'A1', expiresIn: 3599, refreshToken: 'RT-panjang-1' })
      if (url.endsWith('/oauth/refresh')) return res(200, { accessToken: 'A2', expiresIn: 3599 })
      return res(404, {})
    })
    const auth = createCodeAuth({ apiBase: 'https://s', store, fetchFn: fetchFn as never, requestCode, fallback: fallback(), now: () => 1000 })
    const t1 = await auth.request(true)
    expect(t1).toEqual({ accessToken: 'A1', expiresAt: 1000 + 3599_000 })
    expect(m.get('spocket:gauth')).toBe('RT-panjang-1')
    const t2 = await auth.request(false)
    expect(t2.accessToken).toBe('A2')
    expect(requestCode).toHaveBeenCalledTimes(1)
  })

  it('tanpa izin tersimpan, request(false) tidak pernah membuka jendela', async () => {
    const { store } = mem()
    const requestCode = vi.fn(async () => 'x')
    const auth = createCodeAuth({ apiBase: 'https://s', store, fetchFn: vi.fn() as never, requestCode, fallback: fallback() })
    await expect(auth.request(false)).rejects.toMatchObject({ reason: 'expired' })
    expect(requestCode).not.toHaveBeenCalled()
  })

  it('izin dicabut/kedaluwarsa (invalid_grant): token dihapus dan diminta masuk ulang', async () => {
    const { m, store } = mem()
    m.set('spocket:gauth', 'RT-lama-12345')
    const fetchFn = vi.fn(async () => res(400, { error: 'expired', message: 'Izin Google berakhir.' }))
    const auth = createCodeAuth({ apiBase: 'https://s', store, fetchFn: fetchFn as never, requestCode: vi.fn(), fallback: fallback() })
    await expect(auth.request(false)).rejects.toBeInstanceOf(AuthError)
    expect(m.has('spocket:gauth')).toBe(false)
  })

  it('tidak ada internet: bukan AuthError dan izin tetap tersimpan', async () => {
    const { m, store } = mem()
    m.set('spocket:gauth', 'RT-lama-12345')
    const fetchFn = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    const auth = createCodeAuth({ apiBase: 'https://s', store, fetchFn: fetchFn as never, requestCode: vi.fn(), fallback: fallback() })
    const err = await auth.request(false).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(TypeError)
    expect(err).not.toBeInstanceOf(AuthError)
    expect(m.get('spocket:gauth')).toBe('RT-lama-12345')
  })

  it('server belum dikonfigurasi: memakai cara lama (token 1 jam)', async () => {
    const { store } = mem()
    const fb = fallback()
    const fetchFn = vi.fn(async () => res(200, { ok: true, oauthConfigured: false }))
    const auth = createCodeAuth({ apiBase: 'https://s', store, fetchFn: fetchFn as never, requestCode: vi.fn(), fallback: fb })
    expect((await auth.request(true)).accessToken).toBe('legacy')
  })

  it('putuskan: izin dihapus dari perangkat dan dicabut di Google', async () => {
    const { m, store } = mem()
    m.set('spocket:gauth', 'RT-lama-12345')
    const fetchFn = vi.fn(async () => res(200, { ok: true }))
    const auth = createCodeAuth({ apiBase: 'https://s', store, fetchFn: fetchFn as never, requestCode: vi.fn(), fallback: fallback() })
    await auth.revoke('apa-saja')
    expect(m.has('spocket:gauth')).toBe(false)
    expect(fetchFn).toHaveBeenCalledWith('https://s/oauth/revoke', expect.anything())
  })
})
