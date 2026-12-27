import { normalizeCode, verifyTicket } from '../../license-server/src/crypto'
import type { Plan, TicketPayload } from '../../license-server/src/types'

const HOUR = 3_600_000
/** Tiket dianggap perlu disegarkan bila sudah lebih tua dari ini dan internet tersedia. */
const STALE_MS = 12 * HOUR
const MIN_RETRY_MS = 60_000
/** Toleransi jam perangkat mundur sebelum dianggap dimanipulasi. */
const CLOCK_SLACK_MS = HOUR

export type LockReason = 'expired' | 'revoked' | 'device-taken' | 'offline' | 'clock'

export interface LicenseState {
  /** off = lisensi tidak diberlakukan; checking = awal; unlicensed = perlu kode; active = boleh menulis; locked = hanya baca. */
  status: 'off' | 'checking' | 'unlicensed' | 'active' | 'locked'
  reason?: LockReason
  plan?: Plan
  /** Akhir masa lisensi (ms), null = seumur hidup. */
  expiresAt?: number | null
  /** Batas tiket offline saat ini (ms). */
  until?: number
  busy: boolean
  error?: string
  /** Kode sedang dipakai di perangkat lain; tawarkan pemindahan. */
  offerTransfer?: { code: string; takenBy: string | null }
  takenBy?: string | null
  /** Email Google pemilik lisensi (bila masuk lewat Google). */
  email?: string | null
}

interface Stored {
  code: string
  email?: string | null
  ticket: string
  seen: number
  blocked?: { reason: LockReason; expiresAt?: number | null; takenBy?: string | null }
}

export interface KeyValueStore {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}

export interface LicenseDeps {
  apiUrl: string
  publicKey: string
  store?: KeyValueStore
  fetchFn?: typeof fetch
  now?: () => number
  deviceName?: () => string
  newId?: () => string
}

const REC_KEY = 'spocket:license'
const DEV_KEY = 'spocket:device'

export function describeDevice(ua: string): string {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Perangkat'
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${os} · ${br}`
}

const LOCK_TEXT: Record<LockReason, string> = {
  expired: 'Masa lisensi habis. Perpanjang untuk menambah atau mengubah data.',
  revoked: 'Lisensi ini dinonaktifkan. Hubungi penjual.',
  'device-taken': 'Akun ini sedang dipakai di perangkat lain. Masuk lagi dengan Google untuk memindahkannya ke sini.',
  offline: 'Lisensi perlu diperbarui lewat internet.',
  clock: 'Jam perangkat tidak sesuai. Hubungkan ke internet agar lisensi diperiksa ulang.',
}
export const lockText = (r: LockReason) => LOCK_TEXT[r]

class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public body: Record<string, unknown>) {
    super(message)
  }
}

export class LicenseManager {
  readonly enforced: boolean
  private state: LicenseState
  private listeners = new Set<() => void>()
  private lastTry = 0
  private memory = new Map<string, string>()

  constructor(private d: LicenseDeps) {
    this.enforced = !!d.apiUrl && !!d.publicKey
    this.state = { status: this.enforced ? 'checking' : 'off', busy: false }
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => void this.listeners.delete(l)
  }
  getState = () => this.state
  private set(patch: Partial<LicenseState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }
  private replace(next: LicenseState) {
    this.state = next
    this.listeners.forEach((l) => l())
  }

  private now() { return (this.d.now ?? Date.now)() }
  private get f() { return this.d.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a)) }

  private read(k: string): string | null {
    try { return (this.d.store ?? { getItem: (x: string) => this.memory.get(x) ?? null }).getItem(k) } catch { return null }
  }
  private write(k: string, v: string | null) {
    try {
      const s = this.d.store
      if (s) { if (v === null) s.removeItem(k); else s.setItem(k, v) } else if (v === null) this.memory.delete(k); else this.memory.set(k, v)
    } catch { /* penyimpanan penuh/tidak tersedia */ }
  }
  private load(): Stored | null {
    const raw = this.read(REC_KEY)
    if (!raw) return null
    try { return JSON.parse(raw) as Stored } catch { return null }
  }
  private save(s: Stored | null) { this.write(REC_KEY, s ? JSON.stringify(s) : null) }

  private deviceId(): string {
    let id = this.read(DEV_KEY)
    if (!id) {
      id = (this.d.newId ?? (() => crypto.randomUUID()))()
      this.write(DEV_KEY, id)
    }
    return id
  }

  /** Menilai status dari tiket tersimpan, tanpa internet. */
  async evaluate(): Promise<void> {
    if (!this.enforced) return
    const rec = this.load()
    const keep = { busy: this.state.busy, error: this.state.error, offerTransfer: this.state.offerTransfer }
    if (!rec) return this.replace({ status: 'unlicensed', ...keep })
    const p: TicketPayload | null = await verifyTicket(rec.ticket, this.d.publicKey)
    if (!p || p.code !== rec.code || p.deviceId !== this.deviceId()) {
      this.save(null)
      return this.replace({ status: 'unlicensed', ...keep })
    }
    const now = this.now()
    const base = { plan: p.plan, expiresAt: p.exp, until: p.until, email: rec.email ?? null, ...keep }
    if (rec.blocked) return this.replace({ status: 'locked', reason: rec.blocked.reason, ...base, expiresAt: rec.blocked.expiresAt ?? p.exp, takenBy: rec.blocked.takenBy ?? null })
    if (now < rec.seen - CLOCK_SLACK_MS) return this.replace({ status: 'locked', reason: 'clock', ...base })
    if (p.exp !== null && now >= p.exp) return this.replace({ status: 'locked', reason: 'expired', ...base })
    if (now >= p.until) return this.replace({ status: 'locked', reason: 'offline', ...base })
    if (now > rec.seen) this.save({ ...rec, seen: now })
    this.replace({ status: 'active', ...base })
  }

  async start(): Promise<void> {
    await this.evaluate()
    void this.maybeRefresh()
  }

  /** Dipanggil saat internet kembali, aplikasi dibuka lagi, atau berkala. */
  async maybeRefresh(force = false): Promise<void> {
    if (!this.enforced) return
    await this.evaluate()
    const rec = this.load()
    if (!rec || this.state.busy) return
    const p = await verifyTicket(rec.ticket, this.d.publicKey)
    const stale = !p || this.now() - p.iat > STALE_MS
    if (this.state.status === 'active' && !stale) return
    if (!force && this.now() - this.lastTry < MIN_RETRY_MS) return
    await this.refresh(true)
  }

  private async call(path: string, body: Record<string, unknown>): Promise<Record<string, any>> {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 12_000)
    let res: Response
    try {
      res = await this.f(`${this.d.apiUrl}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal })
    } catch {
      throw new ApiError(0, 'network', 'Tidak bisa terhubung ke server lisensi. Periksa internet lalu coba lagi.', {})
    } finally {
      clearTimeout(timer)
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, any>
    if (!res.ok) throw new ApiError(res.status, String(data.error ?? 'server'), String(data.message ?? 'Server lisensi sedang bermasalah. Coba lagi nanti.'), data)
    return data
  }

  /** Memperbarui tiket. silent = tanpa menampilkan error jika gagal karena jaringan. */
  async refresh(silent = false): Promise<void> {
    const rec = this.load()
    if (!this.enforced || !rec) return
    this.lastTry = this.now()
    this.set({ busy: true, ...(silent ? {} : { error: undefined }) })
    try {
      const r = await this.call('/v1/refresh', { code: rec.code, deviceId: this.deviceId() })
      this.save({ code: rec.code, email: rec.email ?? null, ticket: String(r.ticket), seen: Math.max(rec.seen, this.now()) })
      this.set({ busy: false, error: undefined, offerTransfer: undefined })
      await this.evaluate()
    } catch (e) {
      const err = e as ApiError
      const blocked: Record<string, Stored['blocked']> = {
        revoked: { reason: 'revoked' },
        expired: { reason: 'expired', expiresAt: err.body?.expiresAt as number | undefined },
        device_taken: { reason: 'device-taken', takenBy: (err.body?.deviceName as string | null | undefined) ?? null },
      }
      if (err.code === 'invalid_code') {
        this.save(null)
        this.set({ busy: false, error: err.message })
        await this.evaluate()
      } else if (blocked[err.code]) {
        this.save({ ...rec, blocked: blocked[err.code] })
        this.set({ busy: false })
        await this.evaluate()
      } else {
        this.set({ busy: false, ...(silent ? {} : { error: err.message }) })
      }
    }
  }

  /** Mengaktifkan kode. mode 'transfer' mengambil alih lisensi dari perangkat lain. */
  async activate(input: string, mode: 'activate' | 'transfer' = 'activate'): Promise<boolean> {
    if (!this.enforced) return true
    const code = normalizeCode(input)
    if (!code) { this.set({ error: 'Kode tidak valid. Contoh: SPK-ABCD-EFGH-JKLM', offerTransfer: undefined }); return false }
    this.set({ busy: true, error: undefined, offerTransfer: undefined })
    try {
      const name = (this.d.deviceName ?? (() => describeDevice(typeof navigator === 'undefined' ? '' : navigator.userAgent)))()
      const r = await this.call(mode === 'transfer' ? '/v1/transfer' : '/v1/activate', { code, deviceId: this.deviceId(), deviceName: name })
      this.save({ code, ticket: String(r.ticket), seen: this.now() })
      this.set({ busy: false })
      await this.evaluate()
      return true
    } catch (e) {
      const err = e as ApiError
      this.set({
        busy: false,
        error: err.code === 'device_taken' ? `Kode ini sedang dipakai di ${(err.body.deviceName as string | null) ?? 'perangkat lain'}.` : err.message,
        ...(err.code === 'device_taken' ? { offerTransfer: { code, takenBy: (err.body.deviceName as string | null) ?? null } } : {}),
      })
      return false
    }
  }

  /**
   * Masuk dengan Google. `accessToken` berasal dari login Google (scope openid email); server memverifikasi emailnya.
   * `code` opsional: dipasangkan ke email ini bila akun belum punya lisensi.
   */
  async login(accessToken: string, code?: string): Promise<boolean> {
    if (!this.enforced) return true
    const norm = code ? normalizeCode(code) : ''
    if (code && code.trim() && !norm) { this.set({ error: 'Kode tidak valid. Contoh: SPK-ABCD-EFGH-JKLM' }); return false }
    this.set({ busy: true, error: undefined, offerTransfer: undefined })
    try {
      const name = (this.d.deviceName ?? (() => describeDevice(typeof navigator === 'undefined' ? '' : navigator.userAgent)))()
      const r = await this.call('/v1/login', { accessToken, deviceId: this.deviceId(), deviceName: name, ...(norm ? { code: norm } : {}) })
      this.save({ code: String(r.code), email: typeof r.email === 'string' ? r.email : null, ticket: String(r.ticket), seen: this.now() })
      this.set({ busy: false })
      await this.evaluate()
      return true
    } catch (e) {
      this.set({ busy: false, error: (e as ApiError).message })
      return false
    }
  }

  /** Melepas lisensi dari perangkat ini agar bisa dipakai di perangkat lain. Data tidak dihapus. */
  async release(): Promise<boolean> {
    const rec = this.load()
    if (!this.enforced || !rec) return true
    this.set({ busy: true, error: undefined })
    try {
      await this.call('/v1/release', { code: rec.code, deviceId: this.deviceId() })
    } catch (e) {
      const err = e as ApiError
      if (err.code !== 'invalid_code') { this.set({ busy: false, error: err.message }); return false }
    }
    this.save(null)
    this.set({ busy: false })
    await this.evaluate()
    return true
  }

  canWrite(): boolean {
    return this.state.status === 'off' || this.state.status === 'active'
  }

  /** Pesan jika perubahan data harus ditolak, atau null bila boleh. */
  writeBlockMessage(): string | null {
    if (this.canWrite()) return null
    if (this.state.status === 'locked' && this.state.reason) return `${lockText(this.state.reason)} Data tetap bisa dilihat dan diunduh.`
    return 'Aktifkan lisensi untuk mengubah data.'
  }
}
