import type { AppState, Budget, Category, Goal, Transaction, Wallet } from '../types'
import { budgetUsage } from '../lib/finance'
import { toDateInput } from '../lib/dates'

/**
 * Data contoh (MOCK). Semua angka di aplikasi diturunkan dari daftar transaksi ini,
 * jadi saldo, ringkasan, anggaran, dan laporan selalu konsisten satu sama lain.
 * Ini bukan data pengguna dan tidak tersimpan ke server.
 */

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const WALLETS: Wallet[] = [
  { id: 'w-cash', name: 'Uang Tunai', kind: 'cash', openingBalance: 1_500_000 },
  { id: 'w-bca', name: 'Rekening BCA', kind: 'bank', openingBalance: 4_000_000 },
  { id: 'w-gopay', name: 'GoPay', kind: 'ewallet', openingBalance: 300_000 },
  { id: 'w-save', name: 'Dompet Tabungan', kind: 'other', openingBalance: 3_000_000 },
]

export const CATEGORIES: Category[] = [
  { id: 'c-food', name: 'Makan & Minum', type: 'expense', color: '#E58A3F', icon: 'utensils' },
  { id: 'c-transport', name: 'Transportasi', type: 'expense', color: '#D9A520', icon: 'car' },
  { id: 'c-shop', name: 'Belanja Bulanan', type: 'expense', color: '#C8465A', icon: 'cart' },
  { id: 'c-bills', name: 'Tagihan & Utilitas', type: 'expense', color: '#5B8DEF', icon: 'zap' },
  { id: 'c-data', name: 'Pulsa & Data', type: 'expense', color: '#9B6FD1', icon: 'phone' },
  { id: 'c-home', name: 'Rumah & Sewa', type: 'expense', color: '#8D4654', icon: 'home' },
  { id: 'c-health', name: 'Kesehatan', type: 'expense', color: '#3FA7A0', icon: 'heart' },
  { id: 'c-fun', name: 'Hiburan', type: 'expense', color: '#B97883', icon: 'game' },
  { id: 'c-edu', name: 'Pendidikan', type: 'expense', color: '#4E9F6B', icon: 'school' },
  { id: 'c-other', name: 'Lainnya', type: 'expense', color: '#93878A', icon: 'tag' },
  { id: 'i-salary', name: 'Gaji', type: 'income', color: '#4E9F6B', icon: 'briefcase' },
  { id: 'i-biz', name: 'Usaha', type: 'income', color: '#E58A3F', icon: 'store' },
  { id: 'i-bonus', name: 'Bonus', type: 'income', color: '#D9A520', icon: 'gift' },
  { id: 'i-other', name: 'Pemasukan Lain', type: 'income', color: '#5B8DEF', icon: 'cash' },
]

const FOOD_NOTES = ['Makan Siang', 'Warung Makan', 'Kopi', 'Sarapan', 'Bakso', 'Nasi Goreng', 'Makan Malam']
const MONTHS_BACK = 12

export function createSeed(now: Date = new Date()): Omit<AppState, 'status'> {
  const rand = rng(20260101)
  const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min
  const round = (n: number, step: number) => Math.round(n / step) * step
  const txs: Transaction[] = []
  let n = 0

  const add = (
    when: Date,
    t: Omit<Transaction, 'id' | 'date' | 'createdAt' | 'note'> & { note?: string },
  ) => {
    if (when.getTime() > now.getTime()) return // tidak membuat transaksi di masa depan
    txs.push({ ...t, note: t.note ?? '', id: `t-${String(++n).padStart(4, '0')}`, date: when.toISOString(), createdAt: when.toISOString() })
  }

  for (let back = MONTHS_BACK; back >= 0; back--) {
    const y = new Date(now.getFullYear(), now.getMonth() - back, 1).getFullYear()
    const m = new Date(now.getFullYear(), now.getMonth() - back, 1).getMonth()
    const at = (day: number, h = 9, min = 0) => new Date(y, m, day, h, min)

    add(at(1, 8, 30), { type: 'income', amount: 9_500_000, categoryId: 'i-salary', walletId: 'w-bca', note: 'PT Sembada Karya' })
    add(at(12, 15), { type: 'income', amount: round(int(2_500_000, 3_500_000), 50_000), categoryId: 'i-biz', walletId: 'w-bca', note: 'Penjualan online' })
    add(at(2, 10), { type: 'expense', amount: 3_000_000, categoryId: 'c-home', walletId: 'w-bca', note: 'Kontrakan' })
    add(at(5, 9, 15), { type: 'transfer', amount: 1_000_000, walletId: 'w-bca', toWalletId: 'w-save', note: 'Transfer Tabungan' })
    add(at(8, 17), { type: 'expense', amount: round(int(1_600_000, 2_300_000), 50_000), categoryId: 'c-shop', walletId: 'w-bca', note: 'Supermarket' })
    add(at(10, 19), { type: 'expense', amount: 100_000, categoryId: 'c-data', walletId: 'w-gopay', note: 'Telkomsel' })
    add(at(18, 11), { type: 'expense', amount: round(int(400_000, 520_000), 5_000), categoryId: 'c-bills', walletId: 'w-bca', note: 'Listrik PLN' })
    add(at(14, 20), { type: 'expense', amount: round(int(350_000, 600_000), 50_000), categoryId: 'c-edu', walletId: 'w-bca', note: 'Kursus & buku' })
    add(at(22, 14), { type: 'expense', amount: round(int(200_000, 450_000), 50_000), categoryId: 'c-other', walletId: 'w-cash', note: 'Keperluan rumah' })

    for (let i = 0; i < 30; i++) {
      add(at(int(1, 28), int(7, 21), int(0, 59)), {
        type: 'expense', amount: round(int(18_000, 85_000), 500), categoryId: 'c-food',
        walletId: rand() < 0.55 ? 'w-gopay' : 'w-cash', note: FOOD_NOTES[int(0, FOOD_NOTES.length - 1)],
      })
    }
    for (let i = 0; i < 12; i++) {
      const bensin = rand() < 0.25
      add(at(int(1, 28), int(6, 20), int(0, 59)), {
        type: 'expense', amount: bensin ? 50_000 : round(int(10_000, 45_000), 500), categoryId: 'c-transport',
        walletId: bensin ? 'w-cash' : 'w-gopay', note: bensin ? 'Bensin' : 'Ojek Online',
      })
    }
    for (let i = 0; i < int(2, 3); i++) {
      add(at(int(3, 28), int(13, 21)), { type: 'expense', amount: round(int(60_000, 220_000), 5_000), categoryId: 'c-fun', walletId: 'w-gopay', note: 'Nonton & jajan' })
    }
    if (rand() < 0.5) add(at(int(3, 26), 16), { type: 'expense', amount: round(int(80_000, 300_000), 5_000), categoryId: 'c-health', walletId: 'w-cash', note: 'Apotek' })
    if (rand() < 0.25) add(at(int(3, 26), 12), { type: 'income', amount: round(int(300_000, 900_000), 50_000), categoryId: 'i-bonus', walletId: 'w-bca', note: 'Bonus proyek' })
  }

  const goals: Goal[] = [
    { id: 'g-trip', name: 'Liburan Keluarga', target: 10_000_000, targetDate: toDateInput(new Date(now.getFullYear(), now.getMonth() + 6, 15)), icon: 'plane', createdAt: new Date(now.getFullYear(), now.getMonth() - 4, 1).toISOString() },
    { id: 'g-emergency', name: 'Dana Darurat', target: 30_000_000, targetDate: toDateInput(new Date(now.getFullYear(), now.getMonth() + 12, 1)), icon: 'piggy', createdAt: new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString() },
  ]
  // Kontribusi target = transfer BCA → Dompet Tabungan yang terhubung ke target (tidak dihitung ganda).
  const contributions: Array<[string, number, number]> = [
    ['g-trip', 3, 1_500_000], ['g-trip', 2, 1_000_000], ['g-trip', 1, 1_000_000],
    ['g-emergency', 5, 2_000_000], ['g-emergency', 4, 2_000_000], ['g-emergency', 3, 2_000_000], ['g-emergency', 2, 2_000_000],
  ]
  for (const [goalId, back, amount] of contributions) {
    const when = new Date(now.getFullYear(), now.getMonth() - back, 6, 10)
    add(when, { type: 'transfer', amount, walletId: 'w-bca', toWalletId: 'w-save', goalId, note: 'Kontribusi target' })
  }

  txs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  // Batas anggaran dipilih supaya demo memperlihatkan ketiga status (normal / warning / danger).
  const spent = (categoryId: string) =>
    budgetUsage({ id: 'x', categoryId, limit: 1, period: 'monthly' }, txs, now).spent
  const limitFor = (categoryId: string, targetPct: number) =>
    Math.max(100_000, Math.floor(spent(categoryId) / (targetPct / 100) / 10_000) * 10_000)
  const budgets: Budget[] = [
    { id: 'b-food', categoryId: 'c-food', limit: limitFor('c-food', 76), period: 'monthly' },
    { id: 'b-transport', categoryId: 'c-transport', limit: limitFor('c-transport', 45), period: 'monthly' },
    { id: 'b-shop', categoryId: 'c-shop', limit: limitFor('c-shop', 60), period: 'monthly' },
    { id: 'b-fun', categoryId: 'c-fun', limit: limitFor('c-fun', 112), period: 'monthly' },
  ]

  return {
    wallets: WALLETS.map((w) => ({ ...w })),
    categories: CATEGORIES.map((c) => ({ ...c })),
    transactions: txs,
    budgets,
    goals,
    debts: [],
    profile: { name: 'Mas Budi', email: 'budi@spocket.id' },
  }
}
