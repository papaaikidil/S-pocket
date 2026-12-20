import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { createSeed } from '../data/seed'
import { sumFlow, totalBalance, goalSaved } from '../lib/finance'
import { BackupError, parseBackup } from '../lib/backup'
import type { TransactionInput } from '../types'

const NOW = new Date(2026, 11, 21, 12, 0)
let repo: MemoryRepository
beforeEach(() => {
  repo = new MemoryRepository(() => createSeed(NOW))
})

const expense = (amount: number): TransactionInput => ({
  type: 'expense', amount, date: new Date(2026, 11, 21, 9).toISOString(), note: 'Tes', categoryId: 'c-food', walletId: 'w-cash',
})

describe('transaksi', () => {
  it('menambah transaksi mengurangi saldo sebesar nominal', () => {
    const before = totalBalance(repo.getState())
    repo.addTransaction(expense(50_000))
    expect(totalBalance(repo.getState())).toBe(before - 50_000)
  })
  it('menolak input tidak valid', () => {
    expect(() => repo.addTransaction(expense(0))).toThrow()
    expect(() => repo.addTransaction(expense(1.5))).toThrow()
    expect(() => repo.addTransaction({ ...expense(1000), categoryId: 'i-salary' })).toThrow()
    expect(() => repo.addTransaction({ ...expense(1000), walletId: 'nope' })).toThrow()
  })
  it('transfer ke dompet yang sama ditolak dan transfer valid tidak mengubah total', () => {
    const base = { type: 'transfer' as const, amount: 1000, date: new Date(2026, 11, 21, 9).toISOString(), note: '', walletId: 'w-cash' }
    expect(() => repo.addTransaction({ ...base, toWalletId: 'w-cash' })).toThrow()
    const before = totalBalance(repo.getState())
    repo.addTransaction({ ...base, toWalletId: 'w-bca' })
    expect(totalBalance(repo.getState())).toBe(before)
  })
  it('edit = reversal + entri baru; riwayat lama tetap tersimpan', () => {
    const t = repo.addTransaction(expense(50_000))
    const count = repo.getState().transactions.length
    const bal = totalBalance(repo.getState())
    const next = repo.updateTransaction(t.id, expense(80_000))
    const s = repo.getState()
    expect(s.transactions.length).toBe(count + 1)
    expect(s.transactions.find((x) => x.id === t.id)?.voidedAt).toBeTruthy()
    expect(next.replacesId).toBe(t.id)
    expect(totalBalance(s)).toBe(bal - 30_000)
  })
  it('hapus = pembatalan yang bisa diurungkan', () => {
    const t = repo.addTransaction(expense(50_000))
    const before = totalBalance(repo.getState())
    repo.voidTransaction(t.id)
    expect(totalBalance(repo.getState())).toBe(before + 50_000)
    repo.restoreTransaction(t.id)
    expect(totalBalance(repo.getState())).toBe(before)
  })
  it('transaksi yang sudah digantikan tidak bisa dipulihkan (mencegah hitung ganda)', () => {
    const t = repo.addTransaction(expense(50_000))
    repo.updateTransaction(t.id, expense(60_000))
    expect(() => repo.restoreTransaction(t.id)).toThrow()
  })
})

describe('target tabungan', () => {
  it('kontribusi adalah transfer: total saldo tetap, kemajuan target bertambah', () => {
    const before = totalBalance(repo.getState())
    const goal = repo.getState().goals[0]!
    const saved = goalSaved(goal, repo.getState().transactions)
    repo.addContribution(goal.id, { amount: 500_000, walletId: 'w-bca', toWalletId: 'w-save', date: new Date(2026, 11, 21, 9).toISOString() })
    expect(totalBalance(repo.getState())).toBe(before)
    expect(goalSaved(goal, repo.getState().transactions)).toBe(saved + 500_000)
    const flow = sumFlow(repo.getState().transactions)
    expect(flow.income).toBeGreaterThan(0)
  })
})

describe('master data', () => {
  it('dompet/kategori yang punya riwayat tidak bisa dihapus', () => {
    expect(() => repo.deleteWallet('w-cash')).toThrow()
    expect(() => repo.deleteCategory('c-food')).toThrow()
  })
  it('kategori baru tanpa riwayat bisa dihapus', () => {
    const c = repo.addCategory({ name: 'Zakat', type: 'expense', color: '#4E9F6B', icon: 'gift' })
    repo.deleteCategory(c.id)
    expect(repo.getState().categories.find((x) => x.id === c.id)).toBeUndefined()
  })
  it('satu anggaran per kategori per periode', () => {
    expect(() => repo.upsertBudget({ categoryId: 'c-food', limit: 1000, period: 'monthly' })).toThrow()
    expect(() => repo.upsertBudget({ categoryId: 'c-food', limit: 1000, period: 'weekly' })).not.toThrow()
  })
})

describe('backup', () => {
  it('ekspor lalu impor menghasilkan data yang sama', () => {
    const json = repo.exportData()
    const other = new MemoryRepository(() => createSeed(NOW))
    other.addTransaction(expense(1234))
    other.importData(json)
    expect(other.getState().transactions).toEqual(repo.getState().transactions)
  })
  it('menolak berkas rusak tanpa menimpa data', () => {
    const before = repo.getState()
    expect(() => repo.importData('bukan json')).toThrow(BackupError)
    expect(() => repo.importData(JSON.stringify({ app: 'lain' }))).toThrow(BackupError)
    const bad = JSON.parse(repo.exportData())
    bad.data.transactions[0].walletId = 'tidak-ada'
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(BackupError)
    expect(repo.getState()).toBe(before)
  })
})
