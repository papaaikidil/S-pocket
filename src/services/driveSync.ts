import { parseBackup, type BackupData } from '../lib/backup'
import type { AppState } from '../types'
import { DriveError, type DriveApi, type RemoteBackup } from './drive'
import { AuthError, type Auth, type Token } from './googleAuth'

export type SyncStatus =
  | 'disconnected' // belum pernah terhubung
  | 'needs-login' // pernah terhubung, tapi token habis: perlu satu ketukan
  | 'choose' // ada backup di Drive yang berbeda dari data perangkat: pengguna harus memilih
  | 'idle' // terhubung, tidak ada yang tertunda
  | 'pending' // ada perubahan menunggu dicadangkan
  | 'syncing'
  | 'offline' // ada perubahan, menunggu internet
  | 'error'

export interface SyncState {
  status: SyncStatus
  lastBackupAt: string | null
  remote: (RemoteBackup & { transactions: number; wallets: number }) | null
  error: string | null
}

interface RepoLike {
  getState(): AppState
  subscribe(l: () => void): () => void
  exportData(): string
  importData(json: string): void
}
interface Store {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}
export interface SyncDeps {
  repo: RepoLike
  drive: DriveApi
  auth: Auth
  store?: Store
  isOnline?: () => boolean
  now?: () => number
  debounceMs?: number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

const KEY = 'spocket:drive'
interface Persisted { connected: boolean; dirty: boolean; lastBackupAt: string | null; remoteId: string | null }

const dataKeys = ['wallets', 'categories', 'transactions', 'budgets', 'goals', 'debts', 'profile'] as const
const sameData = (a: AppState, b: AppState) => dataKeys.every((k) => a[k] === b[k])
const hasUserData = (s: AppState) => s.transactions.length > 0 || s.budgets.length > 0 || s.goals.length > 0 || s.debts.length > 0

/**
 * Backup otomatis ke Google Drive (appDataFolder). Aturan keselamatan data:
 * - Data perangkat tidak pernah ditimpa otomatis oleh data Drive; pemulihan selalu atas pilihan pengguna.
 * - Jika Drive sudah berisi backup yang berbeda saat pertama terhubung, backup otomatis ditunda sampai pengguna memilih.
 * - Perubahan yang dibuat saat offline ditandai `dirty` (disimpan permanen) dan dicadangkan begitu online dan token tersedia.
 */
export class DriveSync {
  private s: SyncState = { status: 'disconnected', lastBackupAt: null, remote: null, error: null }
  private listeners = new Set<() => void>()
  private token: Token | null = null
  private p: Persisted
  private lastSeen: AppState
  private timer: unknown = null
  private running = false
  private importing = false
  private rerun = false
  private unsubRepo: (() => void) | null = null
  private store: Store
  private deps: Required<Pick<SyncDeps, 'isOnline' | 'now' | 'debounceMs' | 'setTimer' | 'clearTimer'>>

  constructor(private d: SyncDeps) {
    this.store = d.store ?? { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
    this.deps = {
      // navigator.onLine sering salah (false padahal ada koneksi); kegagalan jaringan sungguhan ditangani saat fetch.
      isOnline: d.isOnline ?? (() => true),
      now: d.now ?? (() => Date.now()),
      debounceMs: d.debounceMs ?? 4000,
      setTimer: d.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
      clearTimer: d.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>)),
    }
    this.p = this.load()
    this.lastSeen = d.repo.getState()
    this.s = { ...this.s, lastBackupAt: this.p.lastBackupAt, status: this.p.connected ? (this.p.dirty ? 'pending' : 'idle') : 'disconnected' }
  }

  getState = () => this.s
  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => { this.listeners.delete(l) }
  }

  /** Mulai memantau perubahan data dan koneksi. Dipanggil sekali saat aplikasi dibuka. */
  start() {
    this.unsubRepo ??= this.d.repo.subscribe(() => this.onRepoChange())
    if (this.p.connected && this.p.dirty) this.schedule()
    if (this.p.connected && !this.token) {
      // Izin jangka panjang diperbarui diam-diam (tanpa jendela). Hanya bila gagal baru minta masuk ulang.
      this.set({ status: 'needs-login' })
      void this.resume(false)
    }
  }
  stop() {
    this.unsubRepo?.()
    this.unsubRepo = null
    if (this.timer) this.deps.clearTimer(this.timer)
    this.timer = null
  }

  /** Ketukan pengguna: masuk ke Google, lalu cek isi Drive. */
  async connect(): Promise<void> {
    try {
      this.token = await this.d.auth.request(true)
    } catch (e) {
      return this.fail(e)
    }
    this.p.connected = true
    this.save()
    await this.reconcile()
  }

  /** Dipanggil dari ketukan apa pun jika token habis; mencoba tanpa jendela, lalu dengan jendela. */
  async resume(interactive: boolean): Promise<void> {
    if (!this.p.connected || this.tokenValid()) return
    // interactive=false hanya memperbarui izin yang tersimpan di perangkat: tidak pernah membuka jendela Google.
    try {
      this.token = await this.d.auth.request(interactive)
    } catch (e) {
      if (!interactive) return this.silentFailed(e)
      return this.fail(e)
    }
    if (this.s.status === 'choose') return
    await this.reconcile()
  }

  async disconnect(): Promise<void> {
    const t = this.token?.accessToken
    this.token = null
    this.p = { connected: false, dirty: false, lastBackupAt: null, remoteId: null }
    this.save()
    this.set({ status: 'disconnected', lastBackupAt: null, remote: null, error: null })
    if (t) await this.d.auth.revoke(t).catch(() => undefined)
  }

  /** Pengguna memilih menimpa Drive dengan data perangkat ini. */
  async useDeviceData(): Promise<void> {
    this.p.remoteId = this.s.remote?.id ?? this.p.remoteId
    this.set({ remote: null, status: 'pending' })
    await this.backupNow()
  }

  /** Pengguna memilih memulihkan dari Drive (mengganti data perangkat). */
  async restoreFromDrive(): Promise<BackupData> {
    const tok = await this.ensureToken()
    const remote = this.s.remote ?? (await this.d.drive.find(tok))
    if (!remote) throw new Error('Tidak ada backup di Google Drive.')
    const json = await this.d.drive.download(tok, remote.id)
    const data = parseBackup(json) // tolak berkas rusak sebelum menyentuh data perangkat
    this.importing = true
    try {
      this.d.repo.importData(json)
    } finally {
      this.importing = false
    }
    this.lastSeen = this.d.repo.getState()
    this.p = { ...this.p, dirty: false, remoteId: remote.id, lastBackupAt: remote.modifiedTime }
    this.save()
    this.set({ status: 'idle', remote: null, lastBackupAt: remote.modifiedTime, error: null })
    return data
  }

  /** Cadangkan sekarang (dipakai tombol "Cadangkan sekarang" dan jadwal otomatis). */
  async backupNow(): Promise<void> {
    if (!this.p.connected || this.s.status === 'choose') return
    if (this.running) { this.rerun = true; return }
    if (!this.deps.isOnline()) return this.set({ status: 'offline' })
    // Token habis: perbarui diam-diam dari izin jangka panjang. Jendela Google tidak pernah dibuka dari sini.
    if (!this.tokenValid()) {
      try {
        this.token = await this.d.auth.request(false)
      } catch (e) {
        return this.silentFailed(e)
      }
    }
    this.running = true
    this.set({ status: 'syncing', error: null })
    try {
      // Perangkat lain mungkin sudah menulis backup yang lebih baru: jangan menimpanya diam-diam.
      const current = await this.d.drive.find(this.token!.accessToken)
      if (current && this.p.lastBackupAt && current.modifiedTime !== this.p.lastBackupAt) {
        this.p.remoteId = current.id
        this.save()
        await this.askChoice(current, this.token!.accessToken)
        return
      }
      do {
        this.rerun = false
        const snapshot = this.d.repo.getState()
        const json = this.d.repo.exportData()
        const tok = this.token!.accessToken
        let id = this.p.remoteId
        if (!id) id = (await this.d.drive.find(tok))?.id ?? null
        const res = await this.d.drive.upload(tok, json, id ?? undefined)
        this.p.remoteId = res.id
        this.p.lastBackupAt = res.modifiedTime
        // Jika data berubah selama upload, tetap dianggap kotor.
        this.p.dirty = !sameData(snapshot, this.d.repo.getState())
        this.save()
        this.set({ lastBackupAt: res.modifiedTime })
      } while (this.rerun || this.p.dirty)
      this.set({ status: 'idle' })
    } catch (e) {
      this.fail(e)
    } finally {
      this.running = false
    }
  }

  // --- internal ---

  private async reconcile() {
    this.set({ status: 'syncing', error: null })
    try {
      const tok = this.token!.accessToken
      const remote = await this.d.drive.find(tok)
      const local = this.d.repo.getState()
      if (!remote) {
        this.p.remoteId = null
        this.p.dirty = true
        this.save()
        return this.backupNow()
      }
      this.p.remoteId = remote.id
      if (!this.p.lastBackupAt && hasUserData(local)) {
        // Pertama kali terhubung di perangkat ini dan keduanya punya data: jangan menebak.
        return this.askChoice(remote, tok)
      }
      if (!this.p.lastBackupAt && !hasUserData(local)) {
        // Perangkat baru/kosong: tawarkan pemulihan, jangan otomatis.
        return this.askChoice(remote, tok)
      }
      if (this.p.dirty) return this.backupNow()
      this.set({ status: 'idle', lastBackupAt: this.p.lastBackupAt })
    } catch (e) {
      this.fail(e)
    }
  }

  private async askChoice(remote: RemoteBackup, tok: string) {
    let transactions = 0
    let wallets = 0
    try {
      const data = parseBackup(await this.d.drive.download(tok, remote.id))
      transactions = data.transactions.filter((t) => !t.voidedAt).length
      wallets = data.wallets.length
    } catch {
      // Backup di Drive rusak: tetap tampilkan pilihan; pemulihan akan menolaknya.
    }
    this.set({ status: 'choose', remote: { ...remote, transactions, wallets } })
  }

  private onRepoChange() {
    const now = this.d.repo.getState()
    if (this.importing) return
    if (sameData(now, this.lastSeen)) return
    this.lastSeen = now
    if (!this.p.connected) return
    this.p.dirty = true
    this.save()
    if (this.s.status !== 'choose' && this.s.status !== 'syncing') this.set({ status: this.deps.isOnline() ? (this.tokenValid() ? 'pending' : 'pending') : 'offline' })
    this.schedule()
  }

  private schedule() {
    if (this.timer) this.deps.clearTimer(this.timer)
    this.timer = this.deps.setTimer(() => {
      this.timer = null
      void this.backupNow()
    }, this.deps.debounceMs)
  }

  /** Dipanggil saat koneksi kembali. */
  onOnline() {
    if (this.p.connected && this.p.dirty && this.s.status !== 'choose') void this.backupNow()
  }

  private async ensureToken(): Promise<string> {
    if (!this.tokenValid()) this.token = await this.d.auth.request(false)
    return this.token!.accessToken
  }
  /** Gagal memperbarui izin tanpa jendela: perlu masuk ulang (AuthError) atau hanya sedang tidak ada koneksi/server. */
  private silentFailed(e: unknown) {
    if (e instanceof AuthError) return this.set({ status: 'needs-login', error: null })
    const offline = !this.deps.isOnline() || e instanceof TypeError
    this.set({ status: offline ? 'offline' : 'error', error: offline ? null : e instanceof Error ? e.message : 'Gagal memperbarui izin Google.' })
  }
  private tokenValid() {
    return !!this.token && this.token.expiresAt - 60_000 > this.deps.now()
  }

  private fail(e: unknown) {
    if (e instanceof DriveError && e.isAuth) {
      this.token = null
      return this.set({ status: 'needs-login', error: null })
    }
    if (e instanceof AuthError && e.reason === 'cancelled') {
      return this.set({ status: this.p.connected ? 'needs-login' : 'disconnected', error: null })
    }
    if (!this.p.connected) return this.set({ status: 'disconnected', error: e instanceof Error ? e.message : 'Gagal menghubungkan Google Drive.' })
    const offline = !this.deps.isOnline() || (e instanceof TypeError && /fetch|network/i.test(e.message))
    this.set({ status: offline ? 'offline' : 'error', error: offline ? null : e instanceof Error ? e.message : 'Gagal mencadangkan ke Google Drive.' })
  }

  private set(patch: Partial<SyncState>) {
    this.s = { ...this.s, ...patch }
    this.listeners.forEach((l) => l())
  }
  private load(): Persisted {
    try {
      const raw = this.store.getItem(KEY)
      if (raw) return { connected: false, dirty: false, lastBackupAt: null, remoteId: null, ...(JSON.parse(raw) as Partial<Persisted>) }
    } catch {
      /* abaikan */
    }
    return { connected: false, dirty: false, lastBackupAt: null, remoteId: null }
  }
  private save() {
    try {
      this.store.setItem(KEY, JSON.stringify(this.p))
    } catch {
      /* penyimpanan penuh/diblokir: sinkron tetap jalan untuk sesi ini */
    }
  }
}
