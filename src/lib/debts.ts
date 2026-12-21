import type { AppState, Debt, Transaction } from '../types'

const activeOf = (debt: Debt, txs: Transaction[], role: 'principal' | 'payment') =>
  txs.filter((t) => !t.voidedAt && t.debtId === debt.id && t.debtRole === role)

export const isSelfDebt = (d: Debt) => !!d.counterWalletId

/** Cicilan yang masih berlaku, terbaru dulu. */
export const debtPayments = (debt: Debt, txs: Transaction[]) =>
  activeOf(debt, txs, 'payment').sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

export const debtPaid = (debt: Debt, txs: Transaction[]) => debtPayments(debt, txs).reduce((s, t) => s + t.amount, 0)
export const debtRemaining = (debt: Debt, txs: Transaction[]) => Math.max(0, debt.amount - debtPaid(debt, txs))

export type DebtStatus = 'lunas' | 'terlambat' | 'berjalan'

export function debtStatus(debt: Debt, txs: Transaction[], today: string): DebtStatus {
  if (debtRemaining(debt, txs) === 0) return 'lunas'
  if (debt.dueDate && debt.dueDate < today) return 'terlambat'
  return 'berjalan'
}

export interface DebtTotals {
  /** Sisa yang harus saya bayar ke orang lain. */
  hutang: number
  /** Sisa yang harus orang lain bayar ke saya. */
  piutang: number
  /** Sisa pinjaman antar dompet sendiri (tidak mengubah kekayaan bersih). */
  antarDompet: number
}

export function debtTotals(s: Pick<AppState, 'debts' | 'transactions'>): DebtTotals {
  const t: DebtTotals = { hutang: 0, piutang: 0, antarDompet: 0 }
  for (const d of s.debts) {
    if (d.voidedAt) continue
    const rest = debtRemaining(d, s.transactions)
    if (isSelfDebt(d)) t.antarDompet += rest
    else if (d.kind === 'hutang') t.hutang += rest
    else t.piutang += rest
  }
  return t
}
