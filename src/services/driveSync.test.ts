import { describe, expect, it, vi } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { createDefaults } from '../data/defaults'
import { DriveSync } from './driveSync'
import { createDriveApi, DriveError } from './drive'
import { AuthError, type Auth } from './googleAuth'

/** Drive palsu di memori: satu berkas appData. */
function fakeDrive() {
  let file: { id: string; body: string; modifiedTime: string } | null = null
  let n = 0
  const api = {
    find: vi.fn(async (_t: string) => (file ? { id: file.id, modifiedTime: file.modifiedTime, size: file.body.length } : null)),
    download: vi.fn(async (_t: string, _id: string) => file!.body),
    upload: vi.fn(async (_t: string, json: string, id?: string) => {
      file = { id: id ?? 'f1', body: json, modifiedTime: `2026-12-21T00:00:${String(++n).padStart(2, '0')}Z` }
      return { id: file.id, modifiedTime: file.modifiedTime, size: json.length }
    }),
  }
  return { api, get file() { return file }, set file(v) { file = v } }
}

const okAuth = (): Auth => ({ request: vi.fn(async () => ({ accessToken: 't', expiresAt: Date.now() + 3_600_000 })), revoke: vi.fn(async () => undefined) })

function setup(opts: { online?: () => boolean; auth?: Auth; store?: Map<string, string> } = {}) {
  const repo = new MemoryRepository(() => createDefaults())
  repo.loadDemo() // memberi data nyata
  const drive = fakeDrive()
  const mem = opts.store ?? new Map<string, string>()
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
  const timers: (() => void)[] = []
  const sync = new DriveSync({
    repo, drive: drive.api as never, auth: opts.auth ?? okAuth(), store,
    isOnline: opts.online ?? (() => true), setTimer: (fn) => { timers.push(fn); return timers.length }, clearTimer: () => undefined,
  })
  sync.start()
  return { repo, drive, sync, timers, mem }
}

describe('DriveSync', () => {
  it('terhubung pertama kali, Drive kosong: langsung mencadangkan', async () => {
    const t = setup()
    await t.sync.connect()
    expect(t.drive.api.upload).toHaveBeenCalledTimes(1)
    expect(t.sync.getState().status).toBe('idle')
    expect(t.sync.getState().lastBackupAt).toBeTruthy()
  })

  it('Drive sudah berisi backup dan perangkat punya data: minta pilihan, jangan menimpa', async () => {
    const t = setup()
    t.drive.file = { id: 'old', body: setup().repo.exportData(), modifiedTime: '2026-01-01T00:00:00Z' }
    await t.sync.connect()
    expect(t.sync.getState().status).toBe('choose')
    expect(t.drive.api.upload).not.toHaveBeenCalled()
    // perubahan saat menunggu pilihan juga tidak diunggah
    t.repo.updateProfile({ name: 'X' })
    t.timers.forEach((f) => f())
    await Promise.resolve()
    expect(t.drive.api.upload).not.toHaveBeenCalled()
  })

  it('pilih "gunakan data perangkat": menimpa Drive', async () => {
    const t = setup()
    t.drive.file = { id: 'old', body: '{}', modifiedTime: '2026-01-01T00:00:00Z' }
    await t.sync.connect()
    await t.sync.useDeviceData()
    expect(t.drive.api.upload).toHaveBeenCalledWith('t', expect.any(String), 'old')
    expect(t.sync.getState().status).toBe('idle')
  })

  it('pilih "pulihkan dari Drive": data perangkat diganti dan tidak diunggah ulang', async () => {
    const t = setup()
    const source = setup().repo
    source.updateProfile({ name: 'Dari Drive' })
    t.drive.file = { id: 'old', body: source.exportData(), modifiedTime: '2026-01-01T00:00:00Z' }
    await t.sync.connect()
    await t.sync.restoreFromDrive()
    expect(t.repo.getState().profile.name).toBe('Dari Drive')
    t.timers.forEach((f) => f())
    await Promise.resolve()
    expect(t.drive.api.upload).not.toHaveBeenCalled()
    expect(t.sync.getState().status).toBe('idle')
  })

  it('backup rusak di Drive ditolak dan data perangkat tidak berubah', async () => {
    const t = setup()
    const before = t.repo.getState().transactions.length
    t.drive.file = { id: 'old', body: '{"app":"lain"}', modifiedTime: '2026-01-01T00:00:00Z' }
    await t.sync.connect()
    await expect(t.sync.restoreFromDrive()).rejects.toThrow()
    expect(t.repo.getState().transactions.length).toBe(before)
  })

  it('perubahan dicadangkan otomatis setelah jeda', async () => {
    const t = setup()
    await t.sync.connect()
    t.drive.api.upload.mockClear()
    t.repo.updateProfile({ name: 'Baru' })
    expect(t.sync.getState().status).toBe('pending')
    t.timers.at(-1)!()
    await vi.waitFor(() => expect(t.sync.getState().status).toBe('idle'))
    expect(t.drive.api.upload).toHaveBeenCalledTimes(1)
    expect(JSON.parse(t.drive.file!.body).data.profile.name).toBe('Baru')
  })

  it('offline: perubahan ditandai dan dicadangkan saat kembali online, bahkan setelah aplikasi dibuka ulang', async () => {
    let online = true
    const t = setup({ online: () => online })
    await t.sync.connect()
    t.drive.api.upload.mockClear()
    online = false
    t.repo.updateProfile({ name: 'Offline' })
    t.timers.at(-1)!()
    await Promise.resolve()
    expect(t.sync.getState().status).toBe('offline')
    expect(t.drive.api.upload).not.toHaveBeenCalled()

    // aplikasi ditutup lalu dibuka lagi (store sama, token hilang), sekarang online
    const repo2 = new MemoryRepository(() => createDefaults())
    repo2.importData(t.repo.exportData())
    const sync2 = new DriveSync({ repo: repo2, drive: t.drive.api as never, auth: okAuth(), isOnline: () => true, store: { getItem: (k) => t.mem.get(k) ?? null, setItem: (k, v) => void t.mem.set(k, v), removeItem: () => undefined }, setTimer: (fn) => { fn(); return 1 }, clearTimer: () => undefined })
    sync2.start()
    // Tanpa token, aplikasi menunggu ketukan "Masuk Ulang" (tidak membuka login sendiri); perubahan tetap ditandai.
    await vi.waitFor(() => expect(sync2.getState().status).toBe('needs-login'))
    expect(t.drive.api.upload).not.toHaveBeenCalled()
    await sync2.resume(true)
    await vi.waitFor(() => expect(t.drive.api.upload).toHaveBeenCalledTimes(1))
    expect(JSON.parse(t.drive.file!.body).data.profile.name).toBe('Offline')
  })

  it('perangkat lain menulis lebih baru: tidak menimpa diam-diam', async () => {
    const t = setup()
    await t.sync.connect()
    t.drive.api.upload.mockClear()
    t.drive.file = { ...t.drive.file!, modifiedTime: '2027-01-01T00:00:00Z', body: 'dari-hp-lain' }
    t.repo.updateProfile({ name: 'Lokal' })
    t.timers.at(-1)!()
    await vi.waitFor(() => expect(t.sync.getState().status).toBe('choose'))
    expect(t.drive.api.upload).not.toHaveBeenCalled()
  })

  it('token ditolak (401): minta masuk ulang, bukan error', async () => {
    const t = setup()
    await t.sync.connect()
    t.drive.api.find.mockRejectedValueOnce(new DriveError('expired', 401))
    t.repo.updateProfile({ name: 'Y' })
    t.timers.at(-1)!()
    await vi.waitFor(() => expect(t.sync.getState().status).toBe('needs-login'))
  })

  it('403 dari Drive (mis. API belum aktif) tampil sebagai error, bukan "masuk ulang"', async () => {
    const t = setup()
    await t.sync.connect()
    t.drive.api.find.mockRejectedValueOnce(new DriveError('Drive API has not been used', 403))
    t.repo.updateProfile({ name: 'Q' })
    t.timers.at(-1)!()
    await vi.waitFor(() => expect(t.sync.getState().status).toBe('error'))
    expect(t.sync.getState().error).toContain('Drive API')
  })

  it('token habis + izin jangka panjang masih ada: diperbarui diam-diam (tanpa jendela) lalu backup jalan', async () => {
    const auth: Auth = { request: vi.fn(async () => ({ accessToken: 't', expiresAt: Date.now() + 3_600_000 })), revoke: vi.fn(async () => undefined) }
    const t = setup({ auth })
    await t.sync.connect()
    const sync2 = new DriveSync({ repo: t.repo, drive: t.drive.api as never, auth, store: { getItem: (k) => t.mem.get(k) ?? null, setItem: (k, v) => void t.mem.set(k, v), removeItem: () => undefined }, setTimer: () => 1, clearTimer: () => undefined })
    ;(auth.request as ReturnType<typeof vi.fn>).mockClear()
    sync2.start()
    await sync2.resume(false)
    expect(auth.request).toHaveBeenCalled()
    for (const c of (auth.request as ReturnType<typeof vi.fn>).mock.calls) expect(c[0]).toBe(false)
    expect(sync2.getState().status).not.toBe('needs-login')
  })

  it('izin jangka panjang habis: minta masuk ulang, dan HANYA ketukan yang membuka login', async () => {
    let expired = false
    const auth: Auth = {
      request: vi.fn(async (interactive: boolean) => {
        if (expired && !interactive) throw new AuthError('Perlu masuk ulang.', 'expired')
        return { accessToken: 't', expiresAt: Date.now() + 3_600_000 }
      }),
      revoke: vi.fn(async () => undefined),
    }
    const t = setup({ auth })
    await t.sync.connect()
    expired = true
    ;(auth.request as ReturnType<typeof vi.fn>).mockClear()
    const sync2 = new DriveSync({ repo: t.repo, drive: t.drive.api as never, auth, store: { getItem: (k) => t.mem.get(k) ?? null, setItem: (k, v) => void t.mem.set(k, v), removeItem: () => undefined }, setTimer: () => 1, clearTimer: () => undefined })
    sync2.start()
    await sync2.resume(false)
    await sync2.backupNow()
    expect(sync2.getState().status).toBe('needs-login')
    expect((auth.request as ReturnType<typeof vi.fn>).mock.calls.every((c) => c[0] === false)).toBe(true)
    expired = false
    await sync2.resume(true)
    expect(auth.request).toHaveBeenLastCalledWith(true)
    expect(sync2.getState().status).not.toBe('needs-login')
  })

  it('login dibatalkan pengguna: tetap terputus tanpa pesan error', async () => {
    const auth: Auth = { request: vi.fn(async () => { throw new AuthError('x', 'cancelled') }), revoke: vi.fn(async () => undefined) }
    const t = setup({ auth })
    await t.sync.connect()
    expect(t.sync.getState().status).toBe('disconnected')
    expect(t.sync.getState().error).toBeNull()
  })

  it('putuskan: token dicabut dan tidak ada pencadangan lagi', async () => {
    const auth = okAuth()
    const t = setup({ auth })
    await t.sync.connect()
    await t.sync.disconnect()
    expect(auth.revoke).toHaveBeenCalledWith('t')
    t.drive.api.upload.mockClear()
    t.repo.updateProfile({ name: 'Z' })
    t.timers.forEach((f) => f())
    expect(t.drive.api.upload).not.toHaveBeenCalled()
    expect(t.sync.getState().status).toBe('disconnected')
  })
})

describe('createDriveApi', () => {
  it('mengunggah multipart ke appDataFolder dan memperbarui dengan PATCH', async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, ...(init ? { init } : {}) })
      return new Response(JSON.stringify({ id: 'a', modifiedTime: 'm', size: '5' }), { status: 200 })
    })
    const api = createDriveApi(fetchFn as never)
    await api.upload('tok', '{"a":1}')
    await api.upload('tok', '{"a":2}', 'a')
    expect(calls[0]!.init!.method).toBe('POST')
    expect(String(calls[0]!.init!.body)).toContain('"parents":["appDataFolder"]')
    expect(calls[1]!.init!.method).toBe('PATCH')
    expect((calls[1]!.init!.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })
  it('401 menjadi DriveError.isAuth', async () => {
    const api = createDriveApi((async () => new Response(JSON.stringify({ error: { message: 'bad' } }), { status: 401 })) as never)
    await expect(api.find('x')).rejects.toMatchObject({ status: 401, isAuth: true })
  })
})
