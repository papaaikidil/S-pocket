import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { createSeed } from '../data/seed'
import { parseBackup } from '../lib/backup'
import { goalProgress, goalSaved, totalBalance } from '../lib/finance'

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
