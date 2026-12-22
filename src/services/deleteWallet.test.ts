import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { createSeed } from '../data/seed'

const NOW = new Date(2026, 11, 21, 12, 0)
let repo: MemoryRepository
beforeEach(() => { repo = new MemoryRepository(() => createSeed(NOW)) })

describe('hapus dompet beserta riwayat', () => {
  it('tanpa withHistory ditolak, dengan withHistory dompet dan transaksinya hilang', () => {
    const s = repo.getState()
    const w = s.wallets.find((x) => s.transactions.some((t) => t.walletId === x.id))!
    expect(() => repo.deleteWallet(w.id)).toThrow()
    repo.deleteWallet(w.id, { withHistory: true })
    const n = repo.getState()
    expect(n.wallets.some((x) => x.id === w.id)).toBe(false)
    expect(n.transactions.some((t) => t.walletId === w.id || t.toWalletId === w.id)).toBe(false)
  })
  it('hutang piutang yang melibatkan dompet ikut terhapus utuh', () => {
    repo.reset()
    const a = repo.addWallet({ name: 'A', kind: 'cash', openingBalance: 100000 })
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', walletId: a.id, amount: 50000, date: NOW.toISOString(), note: '' } as never)
    repo.deleteWallet(a.id, { withHistory: true })
    const n = repo.getState()
    expect(n.debts.some((x) => x.id === d.id)).toBe(false)
    expect(n.transactions.some((t) => t.debtId === d.id)).toBe(false)
  })
})
