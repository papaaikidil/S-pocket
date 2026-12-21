import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { createSeed } from '../data/seed'
import { parseBackup } from '../lib/backup'
import { goalProgress, goalSaved, sumFlow, totalBalance } from '../lib/finance'

const NOW = new Date(2026, 11, 21, 12, 0)
let repo: MemoryRepository
beforeEach(() => { repo = new MemoryRepository(() => createSeed(NOW)) })

describe('tabungan manual', () => {
  it('menambah progres tanpa menyentuh dompet, bisa dihapus, dan tetap berdampingan dengan kontribusi dompet', () => {
    const g = repo.addGoal({ name: 'Laptop', target: 1_000_000, targetDate: '2027-06-01', icon: repo.getState().goals[0]?.icon ?? 'target' as never })
    const total0 = totalBalance(repo.getState())
    const tx0 = repo.getState().transactions.length
    repo.addManualSaving(g.id, { amount: 250_000, date: NOW.toISOString(), note: 'Celengan' })
    let st = repo.getState()
    expect(st.transactions.length).toBe(tx0)
    expect(totalBalance(st)).toBe(total0)
    expect(goalSaved(st.goals.find((x) => x.id === g.id)!, st.transactions)).toBe(250_000)
    const [a, b] = st.wallets
    repo.addContribution(g.id, { amount: 100_000, walletId: a!.id, toWalletId: b!.id, date: NOW.toISOString() })
    st = repo.getState()
    expect(goalProgress(st.goals.find((x) => x.id === g.id)!, st.transactions, NOW).saved).toBe(350_000)
    const entry = st.goals.find((x) => x.id === g.id)!.manual![0]!
    repo.removeManualSaving(g.id, entry.id)
    st = repo.getState()
    expect(st.goals.find((x) => x.id === g.id)).not.toHaveProperty('manual')
    expect(goalSaved(st.goals.find((x) => x.id === g.id)!, st.transactions)).toBe(100_000)
  })

  it('menolak nominal tidak valid dan lolos backup', () => {
    const g = repo.getState().goals[0]!
    expect(() => repo.addManualSaving(g.id, { amount: 0, date: NOW.toISOString() })).toThrow()
    expect(() => repo.addManualSaving('x', { amount: 1000, date: NOW.toISOString() })).toThrow()
    repo.addManualSaving(g.id, { amount: 5_000, date: NOW.toISOString() })
    const s = repo.getState()
    const back = parseBackup(JSON.stringify({ app: 's-pocket', version: 1, exportedAt: NOW.toISOString(), data: { wallets: s.wallets, categories: s.categories, transactions: s.transactions, budgets: s.budgets, goals: s.goals, debts: s.debts, profile: s.profile } }))
    expect(back.goals.find((x) => x.id === g.id)?.manual?.[0]?.amount).toBe(5_000)
  })
})

describe('kontribusi tanpa dompet tujuan', () => {
  it('uang keluar dari dompet asal, masuk progres target, bukan pengeluaran; hapus target mengembalikan uang', () => {
    const g = repo.getState().goals[0]!
    const w = repo.getState().wallets[0]!
    const bal0 = totalBalance(repo.getState(), undefined, w.id)
    const saved0 = goalSaved(g, repo.getState().transactions)
    const exp0 = sumFlow(repo.getState().transactions).expense
    const tx = repo.addContribution(g.id, { amount: 300_000, walletId: w.id, date: NOW.toISOString() })
    const st = repo.getState()
    expect(tx.toWalletId).toBeUndefined()
    expect(totalBalance(st, undefined, w.id)).toBe(bal0 - 300_000)
    expect(goalSaved(st.goals.find((x) => x.id === g.id)!, st.transactions)).toBe(saved0 + 300_000)
    expect(sumFlow(st.transactions).expense).toBe(exp0)
    expect(() => repo.updateTransaction(tx.id, { type: 'transfer', amount: 1000, date: NOW.toISOString(), note: '', walletId: w.id, toWalletId: st.wallets[1]!.id })).toThrow()
    const s = repo.getState()
    expect(() => parseBackup(JSON.stringify({ app: 's-pocket', version: 1, exportedAt: NOW.toISOString(), data: { wallets: s.wallets, categories: s.categories, transactions: s.transactions, budgets: s.budgets, goals: s.goals, debts: s.debts, profile: s.profile } }))).not.toThrow()
    repo.deleteGoal(g.id)
    expect(totalBalance(repo.getState(), undefined, w.id)).toBe(bal0)
  })
})
