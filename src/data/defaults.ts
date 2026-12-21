import type { AppState } from '../types'
import { CATEGORIES } from './seed'

/** Kondisi awal pengguna baru: kategori bawaan dan satu dompet kosong. Tanpa transaksi. */
export function createDefaults(): Omit<AppState, 'status'> {
  return {
    wallets: [{ id: 'w-cash', name: 'Uang Tunai', kind: 'cash', openingBalance: 0 }],
    categories: CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    budgets: [],
    goals: [],
    debts: [],
    profile: { name: 'Pengguna', email: '' },
  }
}
