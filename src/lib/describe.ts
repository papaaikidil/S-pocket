import type { AppState, IconKey, Transaction } from '../types'

export interface TxView {
  title: string
  subtitle: string
  icon: IconKey
  color: string
  isTransfer: boolean
}

/** Judul/subjudul/ikon untuk satu transaksi, dihitung dari data (bukan ditulis ulang di banyak komponen). */
export function describeTransaction(t: Transaction, s: Pick<AppState, 'categories' | 'wallets' | 'goals'>): TxView {
  const wallet = s.wallets.find((w) => w.id === t.walletId)?.name ?? 'Dompet'
  if (t.type === 'transfer') {
    const to = s.wallets.find((w) => w.id === t.toWalletId)?.name ?? 'Dompet'
    const goal = t.goalId ? s.goals.find((g) => g.id === t.goalId) : undefined
    return {
      title: goal ? `Tabungan: ${goal.name}` : 'Transfer',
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
