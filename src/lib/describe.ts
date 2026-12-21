import type { AppState, IconKey, Transaction } from '../types'

export interface TxView {
  title: string
  subtitle: string
  icon: IconKey
  color: string
  isTransfer: boolean
}

/** Judul/subjudul/ikon untuk satu transaksi, dihitung dari data (bukan ditulis ulang di banyak komponen). */
export function describeTransaction(t: Transaction, s: Pick<AppState, 'categories' | 'wallets' | 'goals'> & Partial<Pick<AppState, 'debts'>>): TxView {
  const wallet = s.wallets.find((w) => w.id === t.walletId)?.name ?? 'Dompet'
  const debt = t.debtId ? s.debts?.find((x) => x.id === t.debtId) : undefined
  if (debt && t.type !== 'transfer') {
    const who = debt.party || 'Dompet sendiri'
    return {
      title: debt.kind === 'hutang' ? (t.debtRole === 'payment' ? `Bayar hutang: ${who}` : `Hutang: ${who}`) : (t.debtRole === 'payment' ? `Pembayaran piutang: ${who}` : `Piutang: ${who}`),
      subtitle: t.note || wallet,
      icon: 'cash',
      color: '#5B8DEF',
      isTransfer: false,
    }
  }
  if (t.type === 'transfer') {
    const goal = t.goalId ? s.goals.find((g) => g.id === t.goalId) : undefined
    const to = t.toWalletId ? (s.wallets.find((w) => w.id === t.toWalletId)?.name ?? 'Dompet') : goal ? 'Target tabungan' : 'Dompet'
    return {
      title: goal ? `Tabungan: ${goal.name}` : debt ? (t.debtRole === 'payment' ? 'Cicil pinjaman dompet' : 'Pinjaman dompet') : 'Transfer',
      subtitle: `${wallet} → ${to}`,
      icon: 'wallet',
      color: '#C77A2E',
      isTransfer: true,
    }
  }
  const c = s.categories.find((x) => x.id === t.categoryId)
  return {
    title: c?.name ?? 'Tanpa kategori',
    subtitle: t.note || wallet,
    icon: c?.icon ?? 'tag',
    color: c?.color ?? '#93878A',
    isTransfer: false,
  }
}
