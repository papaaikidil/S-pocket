import type {
  AppState, Budget, BudgetPeriod, Category, Debt, DebtKind, Goal, IconKey, Profile, Transaction, TransactionInput, Wallet, WalletKind,
} from '../types'
import { createSeed } from '../data/seed'
import { createBackup, parseBackup } from '../lib/backup'
import { firstError, MAX_AMOUNT, MAX_NOTE, validateTransaction } from '../lib/validation'
import { debtRemaining } from '../lib/debts'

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
export interface DebtInput {
  kind: DebtKind
  /** Nama orang/pihak. Kosong bila pinjaman antar dompet sendiri. */
  party: string
  amount: number
  date: string
  dueDate?: string
  note?: string
  /** Dompet saya. Antar dompet: dompet peminjam (yang menerima uang). Boleh kosong bila saldo tidak perlu diubah. */
  walletId?: string
  /** Antar dompet sendiri: dompet pemberi pinjaman. */
  counterWalletId?: string
}

export interface Repository {
  subscribe(listener: () => void): () => void
  getState(): AppState

  addTransaction(input: TransactionInput): Transaction
  updateTransaction(id: string, input: TransactionInput): Transaction
  voidTransaction(id: string): void
  restoreTransaction(id: string): void

  addWallet(input: { name: string; kind: WalletKind; openingBalance: number; excludeFromTotal?: boolean }): Wallet
  updateWallet(id: string, patch: Partial<Pick<Wallet, 'name' | 'kind' | 'openingBalance' | 'excludeFromTotal'>>): void
  setWalletArchived(id: string, archived: boolean): void
  /** Hapus dompet. Jika sudah punya riwayat, wajib `withHistory`: seluruh transaksinya (dan hutang piutang terkait) ikut dihapus permanen. */
  deleteWallet(id: string, opts?: { withHistory?: boolean }): void

  addCategory(input: Pick<Category, 'name' | 'type' | 'color' | 'icon'>): Category
  updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'color' | 'icon'>>): void
  setCategoryArchived(id: string, archived: boolean): void
  /** Kategori yang dipakai transaksi hanya bisa dihapus dengan `moveTo` (kategori sejenis tujuan pemindahan transaksi); anggarannya ikut dihapus. */
  deleteCategory(id: string, opts?: { moveTo?: string }): void

  upsertBudget(input: { id?: string; categoryId: string; limit: number; period: BudgetPeriod }): Budget
  deleteBudget(id: string): void

  addGoal(input: { name: string; target: number; targetDate: string; icon: IconKey }): Goal
  updateGoal(id: string, patch: Partial<Pick<Goal, 'name' | 'target' | 'targetDate' | 'icon'>>): void
  deleteGoal(id: string): void
  addContribution(goalId: string, input: { amount: number; walletId: string; toWalletId?: string; date: string; note?: string }): Transaction
  addManualSaving(goalId: string, input: { amount: number; date: string; note?: string }): void
  removeManualSaving(goalId: string, entryId: string): void

  addDebt(input: DebtInput): Debt
  updateDebt(id: string, patch: { party?: string; note?: string; dueDate?: string | null }): void
  /** Catat cicilan/pelunasan. Antar dompet sendiri: uang pindah dari dompet peminjam ke pemberi. */
  addDebtPayment(debtId: string, input: { amount: number; walletId?: string; date: string; note?: string }): Transaction
  voidDebtPayment(debtId: string, txId: string): void
  /** Batalkan hutang beserta seluruh pergerakan uangnya (saldo kembali seperti sebelum dicatat). */
  voidDebt(id: string): void
  restoreDebt(id: string): void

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

  private rejectDebtTx(t: Transaction | undefined) {
    if (t?.debtId) throw new Error('Transaksi ini bagian dari Hutang Piutang. Kelola lewat halaman Hutang Piutang.')
  }

  updateTransaction(id: string, input: TransactionInput) {
    const old = this.state.transactions.find((t) => t.id === id)
    this.rejectDebtTx(old)
    if (old && old.type === 'transfer' && !old.toWalletId && old.goalId) throw new Error('Ini kontribusi target tabungan. Hapus lalu catat ulang dari halaman Target Tabungan.')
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
    this.rejectDebtTx(old)
    if (!old || old.voidedAt) throw new Error('Transaksi tidak ditemukan atau sudah dibatalkan.')
    const now = new Date().toISOString()
    this.commit({ transactions: this.state.transactions.map((t) => (t.id === id ? { ...t, voidedAt: now } : t)) })
  }

  restoreTransaction(id: string) {
    const old = this.state.transactions.find((t) => t.id === id)
    this.rejectDebtTx(old)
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

  addWallet(input: { name: string; kind: WalletKind; openingBalance: number; excludeFromTotal?: boolean }) {
    const name = cleanName(input.name, 'Nama dompet')
    if (!Number.isInteger(input.openingBalance) || input.openingBalance < 0) throw new Error('Saldo awal tidak valid.')
    const w: Wallet = { id: uid('w'), name, kind: input.kind, openingBalance: input.openingBalance, ...(input.excludeFromTotal ? { excludeFromTotal: true } : {}) }
    this.commit({ wallets: [...this.state.wallets, w] })
    return w
  }

  updateWallet(id: string, patch: Partial<Pick<Wallet, 'name' | 'kind' | 'openingBalance' | 'excludeFromTotal'>>) {
    if (patch.name !== undefined) patch = { ...patch, name: cleanName(patch.name, 'Nama dompet') }
    if (patch.openingBalance !== undefined && (!Number.isInteger(patch.openingBalance) || patch.openingBalance < 0))
      throw new Error('Saldo awal tidak valid.')
    this.commit({
      wallets: this.state.wallets.map((w) => {
        if (w.id !== id) return w
        const { excludeFromTotal, ...rest } = { ...w, ...patch }
        return excludeFromTotal ? { ...rest, excludeFromTotal: true } : rest
      }),
    })
  }

  setWalletArchived(id: string, archived: boolean) {
    this.commit({ wallets: this.state.wallets.map((w) => (w.id === id ? { ...w, archived } : w)) })
  }

  deleteWallet(id: string, opts?: { withHistory?: boolean }) {
    if (!this.state.wallets.some((w) => w.id === id)) throw new Error('Dompet tidak ditemukan.')
    const touches = (t: Transaction) => t.walletId === id || t.toWalletId === id
    if (this.state.transactions.some(touches) && !opts?.withHistory)
      throw new Error('Dompet ini sudah punya riwayat transaksi. Arsipkan saja agar riwayatnya tetap utuh.')
    // Hutang piutang yang melibatkan dompet ini dihapus utuh (beserta semua pergerakan uangnya), agar saldo dompet lain tidak janggal.
    const debtIds = new Set(this.state.debts.filter((d) => d.walletId === id || d.counterWalletId === id).map((d) => d.id))
    for (const t of this.state.transactions) if (touches(t) && t.debtId) debtIds.add(t.debtId)
    this.commit({
      wallets: this.state.wallets.filter((w) => w.id !== id),
      transactions: this.state.transactions.filter((t) => !touches(t) && !(t.debtId && debtIds.has(t.debtId))),
      debts: this.state.debts.filter((d) => !debtIds.has(d.id)),
    })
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

  deleteCategory(id: string, opts?: { moveTo?: string }) {
    const cat = this.state.categories.find((c) => c.id === id)
    if (!cat) throw new Error('Kategori tidak ditemukan.')
    const hasTx = this.state.transactions.some((t) => t.categoryId === id)
    let moveTo: string | undefined
    if (hasTx) {
      const dest = this.state.categories.find((c) => c.id === opts?.moveTo)
      if (!dest || dest.id === id || dest.type !== cat.type) throw new Error('Pilih kategori tujuan (sejenis) untuk memindahkan transaksinya.')
      moveTo = dest.id
    }
    this.commit({
      categories: this.state.categories.filter((c) => c.id !== id),
      budgets: this.state.budgets.filter((b) => b.categoryId !== id),
      transactions: moveTo ? this.state.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: moveTo } : t)) : this.state.transactions,
    })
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
        // Kontribusi tanpa dompet tujuan dibatalkan agar uangnya kembali ke dompet asal.
        if (!t.toWalletId) return t.voidedAt ? t : { ...t, voidedAt: new Date().toISOString() }
        const { goalId: _g, ...rest } = t
        return rest
      }),
    })
  }

  addContribution(goalId: string, input: { amount: number; walletId: string; toWalletId?: string; date: string; note?: string }) {
    if (!this.state.goals.some((g) => g.id === goalId)) throw new Error('Target tabungan tidak ditemukan.')
    if (!input.toWalletId) {
      // Tanpa dompet tujuan: uang keluar dari dompet asal dan langsung tercatat di target (bukan pengeluaran).
      positiveInt(input.amount, 'Nominal')
      if (!this.state.wallets.some((w) => w.id === input.walletId)) throw new Error('Pilih dompet asal.')
      if (Number.isNaN(new Date(input.date).getTime())) throw new Error('Tanggal tidak valid.')
      const tx: Transaction = {
        id: uid('t'), type: 'transfer', amount: input.amount, date: input.date, note: (input.note ?? 'Kontribusi target').trim(),
        walletId: input.walletId, goalId, createdAt: new Date().toISOString(),
      }
      this.commit({ transactions: [...this.state.transactions, tx] })
      return tx
    }
    return this.addTransaction({
      type: 'transfer', amount: input.amount, date: input.date, note: input.note ?? 'Kontribusi target',
      walletId: input.walletId, toWalletId: input.toWalletId, goalId,
    })
  }

  addManualSaving(goalId: string, input: { amount: number; date: string; note?: string }) {
    const g = this.state.goals.find((x) => x.id === goalId)
    if (!g) throw new Error('Target tabungan tidak ditemukan.')
    positiveInt(input.amount, 'Nominal')
    if (Number.isNaN(new Date(input.date).getTime())) throw new Error('Tanggal tidak valid.')
    const entry = { id: uid('gm'), amount: input.amount, date: input.date, note: (input.note ?? '').trim().slice(0, 120) }
    this.commit({ goals: this.state.goals.map((x) => (x.id === goalId ? { ...x, manual: [...(x.manual ?? []), entry] } : x)) })
  }

  removeManualSaving(goalId: string, entryId: string) {
    this.commit({
      goals: this.state.goals.map((x) => {
        if (x.id !== goalId) return x
        const { manual, ...rest } = x
        const left = (manual ?? []).filter((m) => m.id !== entryId)
        return left.length ? { ...rest, manual: left } : rest
      }),
    })
  }

  /* ---------------- Hutang piutang ---------------- */

  private walletExists(id: string | undefined) {
    return !!id && this.state.wallets.some((w) => w.id === id)
  }

  private debtTx(debt: Debt, role: 'principal' | 'payment', a: { amount: number; date: string; note: string; walletId: string; toWalletId?: string }): Transaction {
    const self = !!debt.counterWalletId
    // Pokok: hutang = uang masuk, piutang = uang keluar. Cicilan kebalikannya. Antar dompet = transfer.
    const incoming = (debt.kind === 'hutang') === (role === 'principal')
    return {
      id: uid('t'),
      type: self ? 'transfer' : incoming ? 'income' : 'expense',
      amount: a.amount,
      date: a.date,
      note: a.note,
      walletId: a.walletId,
      ...(self ? { toWalletId: a.toWalletId } : {}),
      debtId: debt.id,
      debtRole: role,
      createdAt: new Date().toISOString(),
    }
  }

  addDebt(input: DebtInput) {
    if (input.kind !== 'hutang' && input.kind !== 'piutang') throw new Error('Jenis tidak valid.')
    positiveInt(input.amount, 'Nominal')
    if (input.amount > MAX_AMOUNT) throw new Error('Nominal terlalu besar.')
    if (Number.isNaN(new Date(input.date).getTime())) throw new Error('Tanggal tidak valid.')
    if (input.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) throw new Error('Tanggal jatuh tempo tidak valid.')
    const note = (input.note ?? '').trim()
    if (note.length > MAX_NOTE) throw new Error(`Catatan maksimal ${MAX_NOTE} karakter.`)

    const self = !!input.counterWalletId
    let party = ''
    if (self) {
      if (!this.walletExists(input.walletId) || !this.walletExists(input.counterWalletId)) throw new Error('Pilih kedua dompet.')
      if (input.walletId === input.counterWalletId) throw new Error('Dompet peminjam dan pemberi harus berbeda.')
    } else {
      party = cleanName(input.party, 'Nama')
      if (input.walletId && !this.walletExists(input.walletId)) throw new Error('Dompet tidak ditemukan.')
    }

    const debt: Debt = {
      id: uid('d'),
      kind: self ? 'hutang' : input.kind,
      party,
      ...(input.walletId ? { walletId: input.walletId } : {}),
      ...(self ? { counterWalletId: input.counterWalletId } : {}),
      amount: input.amount,
      date: input.date,
      ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      note,
      createdAt: new Date().toISOString(),
    }
    const moves: Transaction[] = []
    if (self) {
      // Pemberi → peminjam.
      moves.push(this.debtTx(debt, 'principal', { amount: debt.amount, date: debt.date, note: 'Pinjaman antar dompet', walletId: debt.counterWalletId!, toWalletId: debt.walletId! }))
    } else if (debt.walletId) {
      moves.push(this.debtTx(debt, 'principal', { amount: debt.amount, date: debt.date, note: debt.kind === 'hutang' ? `Pinjam dari ${party}` : `Pinjamkan ke ${party}`, walletId: debt.walletId }))
    }
    this.commit({ debts: [...this.state.debts, debt], transactions: [...this.state.transactions, ...moves] })
    return debt
  }

  private findDebt(id: string) {
    const d = this.state.debts.find((x) => x.id === id)
    if (!d || d.voidedAt) throw new Error('Catatan tidak ditemukan atau sudah dibatalkan.')
    return d
  }

  updateDebt(id: string, patch: { party?: string; note?: string; dueDate?: string | null }) {
    const d = this.findDebt(id)
    const next: Debt = { ...d }
    if (patch.party !== undefined && !d.counterWalletId) next.party = cleanName(patch.party, 'Nama')
    if (patch.note !== undefined) {
      const n = patch.note.trim()
      if (n.length > MAX_NOTE) throw new Error(`Catatan maksimal ${MAX_NOTE} karakter.`)
      next.note = n
    }
    if (patch.dueDate !== undefined) {
      if (patch.dueDate === null || patch.dueDate === '') delete next.dueDate
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate)) throw new Error('Tanggal jatuh tempo tidak valid.')
      else next.dueDate = patch.dueDate
    }
    this.commit({ debts: this.state.debts.map((x) => (x.id === id ? next : x)) })
  }

  addDebtPayment(debtId: string, input: { amount: number; walletId?: string; date: string; note?: string }) {
    const d = this.findDebt(debtId)
    positiveInt(input.amount, 'Nominal')
    if (Number.isNaN(new Date(input.date).getTime())) throw new Error('Tanggal tidak valid.')
    const note = (input.note ?? '').trim()
    if (note.length > MAX_NOTE) throw new Error(`Catatan maksimal ${MAX_NOTE} karakter.`)
    const rest = debtRemaining(d, this.state.transactions)
    if (rest === 0) throw new Error('Catatan ini sudah lunas.')
    if (input.amount > rest) throw new Error('Nominal melebihi sisa yang harus dibayar.')

    let tx: Transaction
    if (d.counterWalletId) {
      // Peminjam → pemberi.
      tx = this.debtTx(d, 'payment', { amount: input.amount, date: input.date, note: note || 'Bayar pinjaman antar dompet', walletId: d.walletId!, toWalletId: d.counterWalletId })
    } else {
      if (!this.walletExists(input.walletId)) throw new Error('Pilih dompet.')
      tx = this.debtTx(d, 'payment', { amount: input.amount, date: input.date, note: note || (d.kind === 'hutang' ? `Bayar hutang ke ${d.party}` : `Terima pembayaran dari ${d.party}`), walletId: input.walletId! })
    }
    this.commit({ transactions: [...this.state.transactions, tx] })
    return tx
  }

  voidDebtPayment(debtId: string, txId: string) {
    this.findDebt(debtId)
    const t = this.state.transactions.find((x) => x.id === txId)
    if (!t || t.debtId !== debtId || t.debtRole !== 'payment' || t.voidedAt) throw new Error('Cicilan tidak ditemukan.')
    const now = new Date().toISOString()
    this.commit({ transactions: this.state.transactions.map((x) => (x.id === txId ? { ...x, voidedAt: now } : x)) })
  }

  voidDebt(id: string) {
    this.findDebt(id)
    // Cap waktu harus unik: restoreDebt hanya memulihkan transaksi dengan cap yang sama persis.
    const used = new Set(this.state.transactions.filter((t) => t.debtId === id && t.voidedAt).map((t) => t.voidedAt))
    let ms = Date.now()
    while (used.has(new Date(ms).toISOString())) ms++
    const now = new Date(ms).toISOString()
    this.commit({
      debts: this.state.debts.map((x) => (x.id === id ? { ...x, voidedAt: now } : x)),
      transactions: this.state.transactions.map((t) => (t.debtId === id && !t.voidedAt ? { ...t, voidedAt: now } : t)),
    })
  }

  restoreDebt(id: string) {
    const d = this.state.debts.find((x) => x.id === id)
    if (!d || !d.voidedAt) throw new Error('Catatan ini tidak sedang dibatalkan.')
    const stamp = d.voidedAt
    this.commit({
      debts: this.state.debts.map((x) => {
        if (x.id !== id) return x
        const { voidedAt: _v, ...rest } = x
        return rest
      }),
      transactions: this.state.transactions.map((t) => {
        if (t.debtId !== id || t.voidedAt !== stamp) return t
        const { voidedAt: _v, ...rest } = t
        return rest
      }),
    })
  }

  /* ---------------- Profil, backup, reset ---------------- */

  updateProfile(patch: Partial<Profile>) {
    const name = patch.name !== undefined ? cleanName(patch.name, 'Nama') : this.state.profile.name
    const next: Profile = { ...this.state.profile, ...patch, name }
    if ('photo' in patch) {
      if (!patch.photo) delete next.photo
      else if (!/^data:image\/(jpeg|png|webp);base64,/.test(patch.photo) || patch.photo.length > 300_000) throw new Error('Foto tidak valid atau terlalu besar.')
    }
    this.commit({ profile: next })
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

