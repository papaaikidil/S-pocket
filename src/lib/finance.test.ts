import { describe, expect, it } from 'vitest'
import { createSeed } from '../data/seed'
import { buildBuckets, budgetStatus, budgetUsage, expenseByCategory, financialSummary, goalProgress, monthChange, sumFlow, totalBalance, walletBalance } from './finance'
import { getRange, groupLabel, shiftAnchor, toDateInput } from './dates'
import { formatCompact, formatRupiah, parseAmount } from './format'
import type { Transaction, Wallet } from '../types'

const NOW = new Date(2026, 11, 21, 12, 0)
const seed = () => createSeed(NOW)

const tx = (p: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'walletId'>): Transaction => ({
  id: Math.random().toString(36), date: new Date(2026, 11, 10, 10).toISOString(), note: '', createdAt: '', ...p,
})
const wallets: Wallet[] = [
  { id: 'a', name: 'A', kind: 'cash', openingBalance: 1000 },
  { id: 'b', name: 'B', kind: 'bank', openingBalance: 500 },
]

describe('saldo dan transfer', () => {
  it('transfer memindahkan saldo antar dompet tetapi tidak mengubah total', () => {
    const txs = [tx({ type: 'transfer', amount: 300, walletId: 'a', toWalletId: 'b' })]
    expect(walletBalance(wallets[0]!, txs)).toBe(700)
    expect(walletBalance(wallets[1]!, txs)).toBe(800)
    expect(totalBalance({ wallets, transactions: txs })).toBe(1500)
  })
  it('transfer tidak dihitung sebagai pemasukan atau pengeluaran', () => {
    const txs = [tx({ type: 'transfer', amount: 300, walletId: 'a', toWalletId: 'b' })]
    expect(sumFlow(txs)).toEqual({ income: 0, expense: 0 })
  })
  it('transaksi yang dibatalkan (void) diabaikan', () => {
    const txs = [tx({ type: 'expense', amount: 100, walletId: 'a', categoryId: 'x', voidedAt: 'x' })]
    expect(walletBalance(wallets[0]!, txs)).toBe(1000)
    expect(sumFlow(txs).expense).toBe(0)
  })
  it('saldo pada waktu tertentu hanya menghitung transaksi sebelumnya', () => {
    const txs = [tx({ type: 'income', amount: 200, walletId: 'a', categoryId: 'x', date: new Date(2026, 11, 10).toISOString() })]
    expect(walletBalance(wallets[0]!, txs, new Date(2026, 11, 1))).toBe(1000)
    expect(walletBalance(wallets[0]!, txs, new Date(2026, 11, 20))).toBe(1200)
  })
})

describe('data contoh yang konsisten', () => {
  const s = seed()
  const month = getRange('month', NOW)
  it('perubahan saldo bulan ini = pemasukan − pengeluaran bulan ini', () => {
    const flow = sumFlow(s.transactions, month)
    expect(monthChange(s, NOW).amount).toBe(flow.income - flow.expense)
  })
  it('total saldo = jumlah saldo semua dompet', () => {
    const sum = s.wallets.reduce((a, w) => a + walletBalance(w, s.transactions), 0)
    expect(totalBalance(s)).toBe(sum)
  })
  it('jumlah kolom grafik = total arus kas periode', () => {
    for (const p of ['day', 'week', 'month', 'year'] as const) {
      const flow = sumFlow(s.transactions, getRange(p, NOW))
      const b = buildBuckets(s.transactions, p, NOW)
      expect(b.reduce((a, x) => a + x.income, 0)).toBe(flow.income)
      expect(b.reduce((a, x) => a + x.expense, 0)).toBe(flow.expense)
    }
  })
  it('pengeluaran per kategori berjumlah total pengeluaran dan persen 100', () => {
    const slices = expenseByCategory(s.transactions, s.categories, month)
    expect(slices.reduce((a, x) => a + x.amount, 0)).toBe(sumFlow(s.transactions, month).expense)
    expect(Math.round(slices.reduce((a, x) => a + x.percent, 0))).toBe(100)
  })
  it('semua nominal bilangan bulat positif dan tidak ada transaksi di masa depan', () => {
    for (const t of s.transactions) {
      expect(Number.isInteger(t.amount) && t.amount > 0).toBe(true)
      expect(new Date(t.date).getTime()).toBeLessThanOrEqual(NOW.getTime())
    }
  })
  it('anggaran demo memperlihatkan status normal, warning, dan danger', () => {
    const statuses = new Set(s.budgets.map((b) => budgetUsage(b, s.transactions, NOW).status))
    expect(statuses).toEqual(new Set(['normal', 'warning', 'danger']))
  })
})

describe('anggaran dan target', () => {
  it('ambang status', () => {
    expect(budgetStatus(74.9)).toBe('normal')
    expect(budgetStatus(75)).toBe('warning')
    expect(budgetStatus(99.9)).toBe('warning')
    expect(budgetStatus(100)).toBe('danger')
  })
  it('kemajuan target dihitung dari kontribusi transfer yang terhubung', () => {
    const goal = { id: 'g', name: 'G', target: 1000, targetDate: '2027-03-21', icon: 'piggy' as const, createdAt: '' }
    const txs = [
      tx({ type: 'transfer', amount: 250, walletId: 'a', toWalletId: 'b', goalId: 'g' }),
      tx({ type: 'transfer', amount: 100, walletId: 'a', toWalletId: 'b', goalId: 'g', voidedAt: 'x' }),
      tx({ type: 'transfer', amount: 999, walletId: 'a', toWalletId: 'b' }),
    ]
    const p = goalProgress(goal, txs, NOW)
    expect(p.saved).toBe(250)
    expect(p.pct).toBe(25)
    expect(p.remaining).toBe(750)
    expect(p.perMonth).toBe(Math.ceil(750 / Math.ceil(p.daysLeft / 30)))
  })
  it('ringkasan kondisi keuangan', () => {
    expect(financialSummary({ income: 0, expense: 0 }).tone).toBe('empty')
    expect(financialSummary({ income: 100, expense: 120 }).tone).toBe('bad')
    expect(financialSummary({ income: 100, expense: 70 }).tone).toBe('good')
    expect(financialSummary({ income: 100, expense: 90 }).tone).toBe('ok')
  })
})

describe('format dan tanggal', () => {
  it('rupiah', () => {
    expect(formatRupiah(24580000)).toBe('Rp 24.580.000')
    expect(formatRupiah(-350000)).toBe('-Rp 350.000')
    expect(formatRupiah(1250000, { sign: true })).toBe('+Rp 1.250.000')
  })
  it('kompak', () => {
    expect(formatCompact(15_000_000)).toBe('15 jt')
    expect(formatCompact(1_500_000)).toBe('1,5 jt')
    expect(formatCompact(500_000)).toBe('500 rb')
  })
  it('parse nominal hanya digit', () => {
    expect(parseAmount('Rp 350.000')).toBe(350000)
    expect(parseAmount('')).toBe(0)
    expect(parseAmount('abc')).toBe(0)
  })
  it('rentang minggu mulai Senin', () => {
    const r = getRange('week', new Date(2026, 11, 20)) // Minggu
    expect(toDateInput(r.start)).toBe('2026-12-14')
    expect(toDateInput(r.end)).toBe('2026-12-21')
  })
  it('geser bulan dan label kelompok', () => {
    expect(toDateInput(shiftAnchor('month', new Date(2026, 0, 31), -1))).toBe('2025-12-01')
    expect(groupLabel(new Date(2026, 11, 21, 8), NOW)).toContain('Hari ini')
    expect(groupLabel(new Date(2026, 11, 20, 8), NOW)).toContain('Kemarin')
  })
})
