import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRepository } from './memoryRepository'
import { LocalRepository, SpocketDB } from './localRepository'
import { createSeed } from '../data/seed'
import { parseBackup } from '../lib/backup'
import { debtPaid, debtRemaining, debtStatus, debtTotals } from '../lib/debts'
import { sumFlow, totalBalance, walletBalance, expenseByWallet } from '../lib/finance'
import { getRange } from '../lib/dates'

const NOW = new Date(2026, 11, 21, 12, 0)
const DATE = NOW.toISOString()
let repo: MemoryRepository
const bal = (id: string) => walletBalance(repo.getState().wallets.find((w) => w.id === id)!, repo.getState().transactions)
beforeEach(() => { repo = new MemoryRepository(() => createSeed(NOW)) })

describe('hutang (saya berutang ke orang lain)', () => {
  it('uang masuk ke dompet, cicilan mengurangi, lunas di nominal penuh; bukan pemasukan/pengeluaran', () => {
    const flow0 = sumFlow(repo.getState().transactions)
    const cash0 = bal('w-cash')
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 1_000_000, date: DATE, walletId: 'w-cash' })
    expect(bal('w-cash')).toBe(cash0 + 1_000_000)
    expect(debtRemaining(d, repo.getState().transactions)).toBe(1_000_000)

    repo.addDebtPayment(d.id, { amount: 400_000, walletId: 'w-cash', date: DATE })
    expect(bal('w-cash')).toBe(cash0 + 600_000)
    expect(debtRemaining(d, repo.getState().transactions)).toBe(600_000)
    expect(debtTotals(repo.getState())).toMatchObject({ hutang: 600_000, piutang: 0 })

    repo.addDebtPayment(d.id, { amount: 600_000, walletId: 'w-cash', date: DATE })
    expect(bal('w-cash')).toBe(cash0)
    expect(debtStatus(d, repo.getState().transactions, '2026-12-21')).toBe('lunas')
    // laporan arus kas tidak berubah sama sekali
    expect(sumFlow(repo.getState().transactions)).toEqual(flow0)
  })
  it('menolak cicilan melebihi sisa, nominal tidak valid, dan catatan lunas', () => {
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 100_000, date: DATE, walletId: 'w-cash' })
    expect(() => repo.addDebtPayment(d.id, { amount: 100_001, walletId: 'w-cash', date: DATE })).toThrow(/melebihi/i)
    expect(() => repo.addDebtPayment(d.id, { amount: 0, walletId: 'w-cash', date: DATE })).toThrow()
    expect(() => repo.addDebtPayment(d.id, { amount: 1.5, walletId: 'w-cash', date: DATE })).toThrow()
    expect(() => repo.addDebtPayment(d.id, { amount: 1000, walletId: 'nope', date: DATE })).toThrow()
    repo.addDebtPayment(d.id, { amount: 100_000, walletId: 'w-cash', date: DATE })
    expect(() => repo.addDebtPayment(d.id, { amount: 1, walletId: 'w-cash', date: DATE })).toThrow(/lunas/i)
  })
  it('tanpa mengubah saldo bila dompet tidak dipilih', () => {
    const t0 = totalBalance(repo.getState())
    const d = repo.addDebt({ kind: 'hutang', party: 'Ani', amount: 500_000, date: DATE })
    expect(totalBalance(repo.getState())).toBe(t0)
    repo.addDebtPayment(d.id, { amount: 100_000, walletId: 'w-cash', date: DATE })
    expect(totalBalance(repo.getState())).toBe(t0 - 100_000)
  })
})

describe('piutang (orang lain berutang ke saya)', () => {
  it('uang keluar saat dipinjamkan, masuk saat dibayar; pengeluaran dompet tidak bertambah', () => {
    const cash0 = bal('w-cash')
    const byWallet0 = expenseByWallet(repo.getState().transactions, repo.getState().wallets, getRange('month', NOW))
    const d = repo.addDebt({ kind: 'piutang', party: 'Sari', amount: 300_000, date: DATE, walletId: 'w-cash' })
    expect(bal('w-cash')).toBe(cash0 - 300_000)
    expect(debtTotals(repo.getState()).piutang).toBe(300_000)
    repo.addDebtPayment(d.id, { amount: 300_000, walletId: 'w-cash', date: DATE })
    expect(bal('w-cash')).toBe(cash0)
    expect(expenseByWallet(repo.getState().transactions, repo.getState().wallets, getRange('month', NOW))).toEqual(byWallet0)
  })
})

describe('antar dompet sendiri', () => {
  it('uang pindah pemberi → peminjam, total saldo tetap; pengembalian membalikkan', () => {
    const total0 = totalBalance(repo.getState())
    const a0 = bal('w-cash'), b0 = bal('w-bca')
    const d = repo.addDebt({ kind: 'hutang', party: '', amount: 200_000, date: DATE, walletId: 'w-cash', counterWalletId: 'w-bca' })
    expect(bal('w-cash')).toBe(a0 + 200_000)
    expect(bal('w-bca')).toBe(b0 - 200_000)
    expect(totalBalance(repo.getState())).toBe(total0)
    expect(debtTotals(repo.getState())).toMatchObject({ antarDompet: 200_000, hutang: 0, piutang: 0 })
    repo.addDebtPayment(d.id, { amount: 50_000, date: DATE })
    expect(bal('w-cash')).toBe(a0 + 150_000)
    expect(bal('w-bca')).toBe(b0 - 150_000)
    repo.addDebtPayment(d.id, { amount: 150_000, date: DATE })
    expect(bal('w-cash')).toBe(a0)
    expect(bal('w-bca')).toBe(b0)
  })
  it('menolak dompet sama atau tidak ada', () => {
    expect(() => repo.addDebt({ kind: 'hutang', party: '', amount: 1000, date: DATE, walletId: 'w-cash', counterWalletId: 'w-cash' })).toThrow()
    expect(() => repo.addDebt({ kind: 'hutang', party: '', amount: 1000, date: DATE, walletId: 'w-cash', counterWalletId: 'nope' })).toThrow()
    expect(() => repo.addDebt({ kind: 'hutang', party: '', amount: 1000, date: DATE, counterWalletId: 'w-bca' })).toThrow()
  })
})

describe('mengelola catatan', () => {
  it('batalkan cicilan menaikkan lagi sisa dan menyesuaikan saldo', () => {
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 100_000, date: DATE, walletId: 'w-cash' })
    const cash = bal('w-cash')
    const pay = repo.addDebtPayment(d.id, { amount: 40_000, walletId: 'w-cash', date: DATE })
    repo.voidDebtPayment(d.id, pay.id)
    expect(bal('w-cash')).toBe(cash)
    expect(debtPaid(d, repo.getState().transactions)).toBe(0)
  })
  it('hapus catatan mengembalikan saldo ke semula, urungkan memulihkan persis', () => {
    const before = bal('w-cash')
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 100_000, date: DATE, walletId: 'w-cash' })
    const p1 = repo.addDebtPayment(d.id, { amount: 30_000, walletId: 'w-cash', date: DATE })
    repo.addDebtPayment(d.id, { amount: 20_000, walletId: 'w-cash', date: DATE })
    repo.voidDebtPayment(d.id, p1.id) // dibatalkan lebih dulu: tidak ikut pulih
    repo.voidDebt(d.id)
    expect(bal('w-cash')).toBe(before)
    expect(() => repo.addDebtPayment(d.id, { amount: 1000, walletId: 'w-cash', date: DATE })).toThrow()
    repo.restoreDebt(d.id)
    expect(bal('w-cash')).toBe(before + 100_000 - 20_000)
  })
  it('transaksi hutang tidak bisa diubah/dihapus dari halaman transaksi', () => {
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 100_000, date: DATE, walletId: 'w-cash' })
    const tx = repo.getState().transactions.find((t) => t.debtId === d.id)!
    expect(() => repo.voidTransaction(tx.id)).toThrow(/Hutang Piutang/)
    expect(() => repo.updateTransaction(tx.id, { type: 'expense', amount: 1, date: DATE, note: '', categoryId: 'c-food', walletId: 'w-cash' })).toThrow(/Hutang Piutang/)
  })
  it('ubah nama/catatan/jatuh tempo; status terlambat', () => {
    const d = repo.addDebt({ kind: 'piutang', party: 'Sari', amount: 100_000, date: DATE, dueDate: '2026-12-01' })
    expect(debtStatus(d, repo.getState().transactions, '2026-12-21')).toBe('terlambat')
    repo.updateDebt(d.id, { party: 'Sari W', note: 'bensin', dueDate: '2027-01-10' })
    const u = repo.getState().debts[0]!
    expect(u).toMatchObject({ party: 'Sari W', note: 'bensin', dueDate: '2027-01-10' })
    expect(debtStatus(u, repo.getState().transactions, '2026-12-21')).toBe('berjalan')
    repo.updateDebt(d.id, { dueDate: null })
    expect(repo.getState().debts[0]!.dueDate).toBeUndefined()
  })
  it('validasi input', () => {
    expect(() => repo.addDebt({ kind: 'hutang', party: '  ', amount: 1000, date: DATE })).toThrow()
    expect(() => repo.addDebt({ kind: 'hutang', party: 'A', amount: 0, date: DATE })).toThrow()
    expect(() => repo.addDebt({ kind: 'hutang', party: 'A', amount: 1000, date: 'xx' })).toThrow()
    expect(() => repo.addDebt({ kind: 'hutang', party: 'A', amount: 1000, date: DATE, dueDate: '10/01' })).toThrow()
    expect(() => repo.addDebt({ kind: 'hutang', party: 'A', amount: 1000, date: DATE, walletId: 'nope' })).toThrow()
  })
})

describe('backup dan penyimpanan', () => {
  it('ekspor → impor mempertahankan hutang dan transaksinya', () => {
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 100_000, date: DATE, walletId: 'w-cash' })
    repo.addDebtPayment(d.id, { amount: 10_000, walletId: 'w-cash', date: DATE })
    const other = new MemoryRepository(() => createSeed(NOW))
    other.importData(repo.exportData())
    expect(other.getState().debts).toEqual(repo.getState().debts)
    expect(other.getState().transactions).toEqual(repo.getState().transactions)
  })
  it('backup lama (tanpa hutang) tetap bisa dipulihkan', () => {
    const old = JSON.parse(repo.exportData())
    delete old.data.debts
    expect(parseBackup(JSON.stringify(old)).debts).toEqual([])
  })
  it('menolak transaksi hutang yang merujuk catatan yang tidak ada', () => {
    const d = repo.addDebt({ kind: 'hutang', party: 'Budi', amount: 100_000, date: DATE, walletId: 'w-cash' })
    const bad = JSON.parse(repo.exportData())
    bad.data.debts = bad.data.debts.filter((x: { id: string }) => x.id !== d.id)
    expect(() => parseBackup(JSON.stringify(bad))).toThrow()
  })
  it('bertahan setelah aplikasi dibuka ulang (IndexedDB)', async () => {
    const db = new SpocketDB(`debts-${Math.random()}`)
    const a = new LocalRepository(db)
    await a.init()
    const w = a.getState().wallets[0]!
    const d = a.addDebt({ kind: 'piutang', party: 'Sari', amount: 250_000, date: DATE, walletId: w.id })
    a.addDebtPayment(d.id, { amount: 50_000, walletId: w.id, date: DATE })
    await a.flush()
    const b = new LocalRepository(db)
    await b.init()
    expect(b.getState().debts).toHaveLength(1)
    expect(debtRemaining(b.getState().debts[0]!, b.getState().transactions)).toBe(200_000)
  })
})

describe('foto profil', () => {
  const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
  it('menyimpan, mengganti, dan menghapus foto; menolak yang bukan gambar atau terlalu besar', () => {
    repo.updateProfile({ photo: PHOTO })
    expect(repo.getState().profile.photo).toBe(PHOTO)
    expect(() => repo.updateProfile({ photo: 'http://evil.test/x.jpg' })).toThrow()
    expect(() => repo.updateProfile({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(300_001) })).toThrow()
    repo.updateProfile({ name: 'Mas Wildan' })
    expect(repo.getState().profile.photo).toBe(PHOTO) // ganti nama tidak menghapus foto
    repo.updateProfile({ photo: '' })
    expect(repo.getState().profile.photo).toBeUndefined()
  })
  it('ikut backup', () => {
    repo.updateProfile({ photo: PHOTO })
    const other = new MemoryRepository(() => createSeed(NOW))
    other.importData(repo.exportData())
    expect(other.getState().profile.photo).toBe(PHOTO)
  })
})
