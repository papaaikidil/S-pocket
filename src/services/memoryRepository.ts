import type {
  AppState, Budget, BudgetPeriod, Category, Goal, IconKey, Profile, Transaction, TransactionInput, Wallet, WalletKind,
} from '../types'
import { createSeed } from '../data/seed'
import { createBackup, parseBackup } from '../lib/backup'
import { firstError, validateTransaction } from '../lib/validation'

/**
 * SATU-SATUNYA pintu akses data aplikasi.
 *
 * `MemoryRepository` menyimpan state di memori dan memegang semua aturan (validasi, reversal, dsb).
 * `LocalRepository` (IndexedDB/Dexie) menambahkan penyimpanan permanen di perangkat.
 * Komponen hanya memakai antarmuka `Repository`.
 *
 * Aturan integritas yang sudah berlaku di sini:
 *  - Nominal = bilangan bulat rupiah.
 *  - Transaksi tidak diubah di tempat: edit = batalkan yang lama (reversal) + buat yang baru.
 *  - Hapus = pembatalan (`voidedAt`), riwayat tetap ada dan bisa diurungkan.
 *  - Transfer tidak dihitung sebagai pemasukan/pengeluaran.
 *  - Kontribusi target tabungan = transfer yang terhubung ke target (tidak ada pencatatan ganda).
 */
export interface Repository {
  subscribe(listener: () => void): () => void
  getState(): AppState

  addTransaction(input: TransactionInput): Transaction
  updateTransaction(id: string, input: TransactionInput): Transaction
  voidTransaction(id: string): void
  restoreTransaction(id: string): void

  addWallet(input: { name: string; kind: WalletKind; openingBalance: number }): Wallet
  updateWallet(id: string, patch: Partial<Pick<Wallet, 'name' | 'kind' | 'openingBalance'>>): void
  setWalletArchived(id: string, archived: boolean): void
  deleteWallet(id: string): void

  addCategory(input: Pick<Category, 'name' | 'type' | 'color' | 'icon'>): Category
  updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'color' | 'icon'>>): void
  setCategoryArchived(id: string, archived: boolean): void
  deleteCategory(id: string): void

  upsertBudget(input: { id?: string; categoryId: string; limit: number; period: BudgetPeriod }): Budget
  deleteBudget(id: string): void

  addGoal(input: { name: string; target: number; targetDate: string; icon: IconKey }): Goal
  updateGoal(id: string, patch: Partial<Pick<Goal, 'name' | 'target' | 'targetDate' | 'icon'>>): void
  deleteGoal(id: string): void
  addContribution(goalId: string, input: { amount: number; walletId: string; toWalletId: string; date: string; note?: string }): Transaction

  updateProfile(patch: Partial<Profile>): void
  exportData(): string
  importData(json: string): void
  /** Kembali ke kondisi awal (data kosong untuk penyimpanan lokal). */
  reset(): void
  /** Ganti seluruh data dengan data contoh (untuk mencoba aplikasi). */
  loadDemo(): void
  readonly mode: 'local' | 'memory'
  subscribeErrors(listener: (message: string) => void): () => void
}

let counter = 0
const uid = (prefix: string) =>
  `${prefix}-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 8)}`).slice(0, 13)}`

const positiveInt = (n: number, label: string) => {
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${label} harus berupa bilangan bulat lebih dari 0.`)
}
const cleanName = (s: string, label: string) => {
  const v = s.trim()
  if (!v) throw new Error(`${label} wajib diisi.`)
  if (v.length > 40) throw new Error(`${label} maksimal 40 karakter.`)
  return v
}

export class MemoryRepository implements Repository {
  private state: AppState
  private listeners = new Set<() => void>()

  constructor(private seed: () => Omit<AppState, 'status'> = () => createSeed()) {
    this.state = { ...seed(), status: 'ready' }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getState = () => this.state

  /** 'local' = tersimpan di perangkat; 'memory' = hanya di memori (hilang saat ditutup). */
  mode: 'local' | 'memory' = 'memory'
  private errorListeners = new Set<(message: string) => void>()

  subscribeErrors = (listener: (message: string) => void) => {
    this.errorListeners.add(listener)
    return () => {
      this.errorListeners.delete(listener)
    }
  }
  protected emitError(message: string) {
    this.errorListeners.forEach((l) => l(message))
  }

  /** Dipanggil setelah setiap perubahan state; subclass menyimpan perbedaannya ke penyimpanan permanen. */
  protected onCommit(_prev: AppState, _next: AppState): void {}

  /** Mengembalikan pesan bila perubahan harus ditolak (mis. lisensi habis), atau null bila boleh. */
  writeGuard: (() => string | null) | null = null

  protected commit(patch: Partial<AppState>) {
    const blocked = this.writeGuard?.()
    if (blocked) {
      this.emitError(blocked)
      throw new Error(blocked)
    }
    const prev = this.state
    this.state = { ...prev, ...patch }
    this.onCommit(prev, this.state)
    this.listeners.forEach((l) => l())
  }

  /** Mengganti seluruh state tanpa menyimpannya (dipakai saat memuat dari penyimpanan). */
  protected setLoaded(data: Omit<AppState, 'status'>) {
    this.state = { ...data, status: 'ready' }
    this.listeners.forEach((l) => l())
  }

  /* ---------------- Transaksi ---------------- */

  private makeTransaction(input: TransactionInput, replacesId?: string): Transaction {
    const err = firstError(validateTransaction(input, this.state))
    if (err) throw new Error(err)
    const now = new Date().toISOString()
    return {
      id: uid('t'),
      type: input.type,
      amount: input.amount,
      date: input.date,
      note: input.note.trim(),
      walletId: input.walletId,
      ...(input.type === 'transfer' ? { toWalletId: input.toWalletId } : { categoryId: input.categoryId }),
      ...(input.goalId ? { goalId: input.goalId } : {}),
      ...(replacesId ? { replacesId } : {}),
      createdAt: now,
    }
  }

  addTransaction(input: TransactionInput) {
    const tx = this.makeTransaction(input)
    this.commit({ transactions: [...this.state.transactions, tx] })
    return tx
  }

  updateTransaction(id: string, input: TransactionInput) {
    const old = this.state.transactions.find((t) => t.id === id)
    if (!old || old.voidedAt) throw new Error('Transaksi tidak ditemukan atau sudah dibatalkan.')
    const tx = this.makeTransaction({ ...input, goalId: input.goalId ?? old.goalId }, id)
    const now = new Date().toISOString()
    this.commit({
      transactions: [...this.state.transactions.map((t) => (t.id === id ? { ...t, voidedAt: now } : t)), tx],
    })
    return tx
  }

  voidTransaction(id: string) {
    const old = this.state.transactions.find((t) => t.id === id)
    if (!old || old.voidedAt) throw new Error('Transaksi tidak ditemukan atau sudah dibatalkan.')
    const now = new Date().toISOString()
    this.commit({ transactions: this.state.transactions.map((t) => (t.id === id ? { ...t, voidedAt: now } : t)) })
  }

  restoreTransaction(id: string) {
    const old = this.state.transactions.find((t) => t.id === id)
    if (!old || !old.voidedAt) throw new Error('Transaksi ini tidak sedang dibatalkan.')
    if (this.state.transactions.some((t) => !t.voidedAt && t.replacesId === id)) {
      throw new Error('Transaksi ini sudah digantikan oleh versi yang lebih baru.')
    }
    this.commit({
      transactions: this.state.transactions.map((t) => {
        if (t.id !== id) return t
        const { voidedAt: _v, ...rest } = t
        return rest
      }),
    })
  }

  /* ---------------- Dompet ---------------- */

  addWallet(input: { name: string; kind: WalletKind; openingBalance: number }) {
    const name = cleanName(input.name, 'Nama dompet')
    if (!Number.isInteger(input.openingBalance) || input.openingBalance < 0) throw new Error('Saldo awal tidak valid.')
    const w: Wallet = { id: uid('w'), name, kind: input.kind, openingBalance: input.openingBalance }
    this.commit({ wallets: [...this.state.wallets, w] })
    return w
  }

  updateWallet(id: string, patch: Partial<Pick<Wallet, 'name' | 'kind' | 'openingBalance'>>) {
    if (patch.name !== undefined) patch = { ...patch, name: cleanName(patch.name, 'Nama dompet') }
    if (patch.openingBalance !== undefined && (!Number.isInteger(patch.openingBalance) || patch.openingBalance < 0))
      throw new Error('Saldo awal tidak valid.')
    this.commit({ wallets: this.state.wallets.map((w) => (w.id === id ? { ...w, ...patch } : w)) })
  }

  setWalletArchived(id: string, archived: boolean) {
    this.commit({ wallets: this.state.wallets.map((w) => (w.id === id ? { ...w, archived } : w)) })
  }

  deleteWallet(id: string) {
    if (this.state.transactions.some((t) => t.walletId === id || t.toWalletId === id))
      throw new Error('Dompet ini sudah punya riwayat transaksi. Arsipkan saja agar riwayatnya tetap utuh.')
    this.commit({ wallets: this.state.wallets.filter((w) => w.id !== id) })
  }

  /* ---------------- Kategori ---------------- */

  addCategory(input: Pick<Category, 'name' | 'type' | 'color' | 'icon'>) {
    const name = cleanName(input.name, 'Nama kategori')
    if (this.state.categories.some((c) => c.type === input.type && c.name.toLowerCase() === name.toLowerCase()))
      throw new Error('Kategori dengan nama itu sudah ada.')
    const c: Category = { id: uid('c'), ...input, name }
    this.commit({ categories: [...this.state.categories, c] })
    return c
  }

  updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'color' | 'icon'>>) {
    const cur = this.state.categories.find((c) => c.id === id)
    if (!cur) throw new Error('Kategori tidak ditemukan.')
    if (patch.name !== undefined) {
      const name = cleanName(patch.name, 'Nama kategori')
      if (this.state.categories.some((c) => c.id !== id && c.type === cur.type && c.name.toLowerCase() === name.toLowerCase()))
        throw new Error('Kategori dengan nama itu sudah ada.')
      patch = { ...patch, name }
    }
    this.commit({ categories: this.state.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  }

  setCategoryArchived(id: string, archived: boolean) {
    this.commit({ categories: this.state.categories.map((c) => (c.id === id ? { ...c, archived } : c)) })
  }

  deleteCategory(id: string) {
    if (this.state.transactions.some((t) => t.categoryId === id) || this.state.budgets.some((b) => b.categoryId === id))
      throw new Error('Kategori ini dipakai transaksi atau anggaran. Arsipkan saja agar riwayatnya tetap utuh.')
    this.commit({ categories: this.state.categories.filter((c) => c.id !== id) })
  }

  /* ---------------- Anggaran ---------------- */

  upsertBudget(input: { id?: string; categoryId: string; limit: number; period: BudgetPeriod }) {
    positiveInt(input.limit, 'Batas anggaran')
    const cat = this.state.categories.find((c) => c.id === input.categoryId)
    if (!cat || cat.type !== 'expense') throw new Error('Pilih kategori pengeluaran.')
    const dup = this.state.budgets.find((b) => b.categoryId === input.categoryId && b.period === input.period && b.id !== input.id)
    if (dup) throw new Error('Kategori ini sudah punya anggaran untuk periode tersebut.')
    if (input.id && this.state.budgets.some((b) => b.id === input.id)) {
      const next: Budget = { id: input.id, categoryId: input.categoryId, limit: input.limit, period: input.period }
      this.commit({ budgets: this.state.budgets.map((b) => (b.id === input.id ? next : b)) })
      return next
    }
    const b: Budget = { id: uid('b'), categoryId: input.categoryId, limit: input.limit, period: input.period }
    this.commit({ budgets: [...this.state.budgets, b] })
    return b
  }

  deleteBudget(id: string) {
    this.commit({ budgets: this.state.budgets.filter((b) => b.id !== id) })
  }

  /* ---------------- Target tabungan ---------------- */

  addGoal(input: { name: string; target: number; targetDate: string; icon: IconKey }) {
    const name = cleanName(input.name, 'Nama target')
    positiveInt(input.target, 'Nominal target')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) throw new Error('Tanggal target tidak valid.')
    const g: Goal = { id: uid('g'), name, target: input.target, targetDate: input.targetDate, icon: input.icon, createdAt: new Date().toISOString() }
    this.commit({ goals: [...this.state.goals, g] })
    return g
  }

  updateGoal(id: string, patch: Partial<Pick<Goal, 'name' | 'target' | 'targetDate' | 'icon'>>) {
    if (patch.name !== undefined) patch = { ...patch, name: cleanName(patch.name, 'Nama target') }
    if (patch.target !== undefined) positiveInt(patch.target, 'Nominal target')
    this.commit({ goals: this.state.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) })
  }

  deleteGoal(id: string) {
    // Kontribusi lama tetap ada sebagai transfer biasa (saldo dompet tidak berubah).
    this.commit({
      goals: this.state.goals.filter((g) => g.id !== id),
      transactions: this.state.transactions.map((t) => {
        if (t.goalId !== id) return t
        const { goalId: _g, ...rest } = t
        return rest
      }),
    })
  }

  addContribution(goalId: string, input: { amount: number; walletId: string; toWalletId: string; date: string; note?: string }) {
    if (!this.state.goals.some((g) => g.id === goalId)) throw new Error('Target tabungan tidak ditemukan.')
    return this.addTransaction({
      type: 'transfer', amount: input.amount, date: input.date, note: input.note ?? 'Kontribusi target',
      walletId: input.walletId, toWalletId: input.toWalletId, goalId,
    })
  }

  /* ---------------- Profil, backup, reset ---------------- */

  updateProfile(patch: Partial<Profile>) {
    const name = patch.name !== undefined ? cleanName(patch.name, 'Nama') : this.state.profile.name
    this.commit({ profile: { ...this.state.profile, ...patch, name } })
  }

  exportData() {
    return JSON.stringify(createBackup(this.state), null, 2)
  }

  importData(json: string) {
    const data = parseBackup(json)
    this.commit({ ...data, status: 'ready' })
  }

  reset() {
    this.commit({ ...this.seed(), status: 'ready' })
  }

  loadDemo() {
    this.commit({ ...createSeed(), status: 'ready' })
  }
}

