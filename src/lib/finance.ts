import type {
  AppState, Budget, BudgetStatus, Category, Goal, Period, Transaction, Wallet,
} from '../types'
import { getRange, inRange, startOfMonth, type Range } from './dates'

/* ------------------------------------------------------------------ */
/* Saldo                                                               */
/* ------------------------------------------------------------------ */

export const isActive = (t: Transaction) => !t.voidedAt
export const activeTransactions = (txs: Transaction[]) => txs.filter(isActive)

/** Perubahan saldo satu dompet akibat satu transaksi. Transfer tidak mengubah total. */
export function walletDelta(walletId: string, t: Transaction): number {
  switch (t.type) {
    case 'income':
      return t.walletId === walletId ? t.amount : 0
    case 'expense':
      return t.walletId === walletId ? -t.amount : 0
    case 'transfer': {
      let d = 0
      if (t.walletId === walletId) d -= t.amount
      if (t.toWalletId === walletId) d += t.amount
      return d
    }
  }
}

/** Saldo dompet; jika `before` diberikan, hanya transaksi sebelum waktu itu. */
export function walletBalance(wallet: Wallet, txs: Transaction[], before?: Date): number {
  const limit = before?.getTime()
  let bal = wallet.openingBalance
  for (const t of txs) {
    if (t.voidedAt) continue
    if (limit !== undefined && new Date(t.date).getTime() >= limit) continue
    bal += walletDelta(wallet.id, t)
  }
  return bal
}

/**
 * Total saldo seluruh dompet yang dihitung (dompet "dikecualikan dari total" dilewati), atau satu dompet
 * (apa pun statusnya) jika walletId diberikan.
 */
export function totalBalance(state: Pick<AppState, 'wallets' | 'transactions'>, before?: Date, walletId?: string): number {
  return state.wallets
    .filter((w) => (walletId ? w.id === walletId : !w.excludeFromTotal))
    .reduce((sum, w) => sum + walletBalance(w, state.transactions, before), 0)
}

/** Transaksi untuk total pemasukan/pengeluaran: yang berasal dari dompet dikecualikan dibuang. */
export function countedTransactions(state: Pick<AppState, 'wallets' | 'transactions'>): Transaction[] {
  const out = new Set(state.wallets.filter((w) => w.excludeFromTotal).map((w) => w.id))
  return out.size ? state.transactions.filter((t) => !out.has(t.walletId)) : state.transactions
}

export interface BalanceChange {
  amount: number
  percent: number | null
}

/** Perubahan total saldo dibanding akhir bulan lalu (termasuk uang pinjaman yang masuk/keluar). */
export function monthChange(state: Pick<AppState, 'wallets' | 'transactions'>, now: Date): BalanceChange {
  const base = totalBalance(state, startOfMonth(now))
  const amount = totalBalance(state) - base
  return { amount, percent: base > 0 ? (amount / base) * 100 : null }
}

/* ------------------------------------------------------------------ */
/* Arus kas                                                            */
/* ------------------------------------------------------------------ */

export interface Flow {
  income: number
  expense: number
}

export function sumFlow(txs: Transaction[], range?: Range, walletId?: string): Flow {
  let income = 0
  let expense = 0
  for (const t of txs) {
    if (t.voidedAt || t.debtId || t.type === 'transfer') continue
    if (walletId && t.walletId !== walletId) continue
    if (range && !inRange(t.date, range)) continue
    if (t.type === 'income') income += t.amount
    else expense += t.amount
  }
  return { income, expense }
}

export interface Bucket extends Flow {
  label: string
}

const DAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** Pecah arus kas dalam satu periode menjadi kolom grafik. Jumlah semua kolom = sumFlow periode itu. */
export function buildBuckets(txs: Transaction[], period: Period, anchor: Date, walletId?: string): Bucket[] {
  const range = getRange(period, anchor)
  let buckets: Bucket[]
  let indexOf: (d: Date) => number
  switch (period) {
    case 'day':
      buckets = [0, 4, 8, 12, 16, 20].map((h) => ({ label: String(h).padStart(2, '0'), income: 0, expense: 0 }))
      indexOf = (d) => Math.floor(d.getHours() / 4)
      break
    case 'week':
      buckets = DAY_LABELS.map((label) => ({ label, income: 0, expense: 0 }))
      indexOf = (d) => (d.getDay() + 6) % 7
      break
    case 'month': {
      const n = new Date(range.end.getTime() - 1).getDate()
      buckets = Array.from({ length: n }, (_, i) => ({ label: String(i + 1), income: 0, expense: 0 }))
      indexOf = (d) => d.getDate() - 1
      break
    }
    case 'year':
      buckets = MONTH_LABELS.map((label) => ({ label, income: 0, expense: 0 }))
      indexOf = (d) => d.getMonth()
      break
  }
  for (const t of txs) {
    if (t.voidedAt || t.debtId || t.type === 'transfer') continue
    if (walletId && t.walletId !== walletId) continue
    if (!inRange(t.date, range)) continue
    const b = buckets[indexOf(new Date(t.date))]
    if (!b) continue
    if (t.type === 'income') b.income += t.amount
    else b.expense += t.amount
  }
  return buckets
}

export interface Slice {
  id: string
  label: string
  color: string
  amount: number
  percent: number
}

export function expenseByCategory(txs: Transaction[], categories: Category[], range: Range, walletId?: string): Slice[] {
  const totals = new Map<string, number>()
  for (const t of txs) {
    if (t.voidedAt || t.type !== 'expense' || !t.categoryId) continue
    if (walletId && t.walletId !== walletId) continue
    if (!inRange(t.date, range)) continue
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amount)
  }
  const sum = [...totals.values()].reduce((a, b) => a + b, 0)
  return [...totals.entries()]
    .map(([id, amount]) => {
      const c = categories.find((x) => x.id === id)
      return { id, label: c?.name ?? 'Tanpa kategori', color: c?.color ?? '#B9B0B2', amount, percent: sum ? (amount / sum) * 100 : 0 }
    })
    .sort((a, b) => b.amount - a.amount)
}

export function expenseByWallet(txs: Transaction[], wallets: Wallet[], range: Range): Slice[] {
  const totals = new Map<string, number>()
  for (const t of txs) {
    if (t.voidedAt || t.debtId || t.type !== 'expense') continue
    if (!inRange(t.date, range)) continue
    totals.set(t.walletId, (totals.get(t.walletId) ?? 0) + t.amount)
  }
  const sum = [...totals.values()].reduce((a, b) => a + b, 0)
  return [...totals.entries()]
    .map(([id, amount]) => {
      const w = wallets.find((x) => x.id === id)
      return { id, label: w?.name ?? 'Dompet', color: '#B97883', amount, percent: sum ? (amount / sum) * 100 : 0 }
    })
    .sort((a, b) => b.amount - a.amount)
}

/** Perubahan persen dibanding periode sebelumnya; null jika pembanding 0. */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null
  return ((current - previous) / previous) * 100
}

export interface FinancialSummary {
  net: number
  savingsRate: number | null
  tone: 'good' | 'ok' | 'bad' | 'empty'
}

export function financialSummary(flow: Flow): FinancialSummary {
  const net = flow.income - flow.expense
  if (flow.income === 0 && flow.expense === 0) return { net, savingsRate: null, tone: 'empty' }
  const savingsRate = flow.income > 0 ? (net / flow.income) * 100 : null
  if (net < 0) return { net, savingsRate, tone: 'bad' }
  if (savingsRate !== null && savingsRate >= 20) return { net, savingsRate, tone: 'good' }
  return { net, savingsRate, tone: 'ok' }
}

/* ------------------------------------------------------------------ */
/* Anggaran                                                            */
/* ------------------------------------------------------------------ */

export const WARNING_THRESHOLD = 75

export function budgetStatus(pct: number): BudgetStatus {
  if (pct >= 100) return 'danger'
  if (pct >= WARNING_THRESHOLD) return 'warning'
  return 'normal'
}

export interface BudgetUsage {
  spent: number
  remaining: number
  pct: number
  status: BudgetStatus
}

export function budgetRange(b: Budget, now: Date): Range {
  return getRange(b.period === 'weekly' ? 'week' : 'month', now)
}

export function budgetUsage(b: Budget, txs: Transaction[], now: Date): BudgetUsage {
  const range = budgetRange(b, now)
  let spent = 0
  for (const t of txs) {
    if (t.voidedAt || t.type !== 'expense' || t.categoryId !== b.categoryId) continue
    if (inRange(t.date, range)) spent += t.amount
  }
  const pct = b.limit > 0 ? (spent / b.limit) * 100 : 0
  return { spent, remaining: b.limit - spent, pct, status: budgetStatus(pct) }
}

/** Ringkasan seluruh anggaran bulanan (anggaran mingguan tidak dijumlahkan agar tidak menyesatkan). */
export function budgetOverview(budgets: Budget[], txs: Transaction[], now: Date) {
  let limit = 0
  let spent = 0
  for (const b of budgets) {
    if (b.period !== 'monthly') continue
    const u = budgetUsage(b, txs, now)
    limit += b.limit
    spent += u.spent
  }
  return { limit, spent, remaining: limit - spent }
}

/* ------------------------------------------------------------------ */
/* Target tabungan                                                     */
/* ------------------------------------------------------------------ */

export const goalContributions = (goal: Goal, txs: Transaction[]) =>
  txs
    .filter((t) => !t.voidedAt && t.goalId === goal.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

export const goalSaved = (goal: Goal, txs: Transaction[]) =>
  goalContributions(goal, txs).reduce((sum, t) => sum + t.amount, 0) + (goal.manual ?? []).reduce((sum, m) => sum + m.amount, 0)

export interface GoalProgress {
  saved: number
  pct: number
  remaining: number
  daysLeft: number
  perMonth: number | null
  done: boolean
}

export function goalProgress(goal: Goal, txs: Transaction[], now: Date): GoalProgress {
  const saved = goalSaved(goal, txs)
  const remaining = Math.max(0, goal.target - saved)
  const pct = goal.target > 0 ? Math.min(100, (saved / goal.target) * 100) : 0
  const [y, m, d] = goal.targetDate.split('-').map(Number) as [number, number, number]
  const daysLeft = Math.ceil((new Date(y, m - 1, d).getTime() - now.getTime()) / 86_400_000)
  const done = saved >= goal.target
  const perMonth = done || daysLeft <= 0 ? null : Math.ceil(remaining / Math.max(1, Math.ceil(daysLeft / 30)))
  return { saved, pct, remaining, daysLeft, perMonth, done }
}
