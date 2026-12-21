import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { createSeed } from '../data/seed'
import { parseBackup } from '../lib/backup'
import { countedTransactions, sumFlow, totalBalance, walletBalance } from '../lib/finance'

const NOW = new Date(2026, 11, 21, 12, 0)
let repo: MemoryRepository
beforeEach(() => { repo = new MemoryRepository(() => createSeed(NOW)) })

describe('kecualikan dompet dari total', () => {
  it('total saldo tidak memuat dompet yang dikecualikan, tapi saldo dompetnya tetap benar', () => {
    const s0 = repo.getState()
    const total0 = totalBalance(s0)
    const w = s0.wallets[0]!
    const own = walletBalance(w, s0.transactions)
    repo.updateWallet(w.id, { excludeFromTotal: true })
    const s1 = repo.getState()
    expect(totalBalance(s1)).toBe(total0 - own)
    expect(walletBalance(s1.wallets.find((x) => x.id === w.id)!, s1.transactions)).toBe(own)
    expect(totalBalance(s1, undefined, w.id)).toBe(own)
  })

  it('pemasukan/pengeluaran dompet itu tidak dihitung; mematikan kembali memulihkan', () => {
    const w = repo.getState().wallets[0]!
    const cat = repo.getState().categories.find((c) => c.type === 'expense')!
    repo.addTransaction({ type: 'expense', amount: 77_000, date: NOW.toISOString(), note: '', walletId: w.id, categoryId: cat.id })
    const before = sumFlow(countedTransactions(repo.getState())).expense
    repo.updateWallet(w.id, { excludeFromTotal: true })
    expect(sumFlow(countedTransactions(repo.getState())).expense).toBeLessThanOrEqual(before - 77_000)
    repo.updateWallet(w.id, { excludeFromTotal: false })
    expect(repo.getState().wallets.find((x) => x.id === w.id)).not.toHaveProperty('excludeFromTotal')
    expect(sumFlow(countedTransactions(repo.getState())).expense).toBe(before)
  })

  it('dompet baru bisa langsung dikecualikan dan lolos validasi backup', () => {
    const w = repo.addWallet({ name: 'Dana Usaha', kind: 'bank', openingBalance: 5_000_000, excludeFromTotal: true })
    expect(w.excludeFromTotal).toBe(true)
    const s = repo.getState()
    const back = parseBackup(JSON.stringify({ app: 's-pocket', version: 1, exportedAt: NOW.toISOString(), data: { wallets: s.wallets, categories: s.categories, transactions: s.transactions, budgets: s.budgets, goals: s.goals, debts: s.debts, profile: s.profile } }))
    expect(back.wallets.find((x) => x.id === w.id)?.excludeFromTotal).toBe(true)
  })
})
