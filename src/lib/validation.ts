import type { Category, TransactionInput, Wallet } from '../types'

export const MAX_AMOUNT = 999_999_999_999
export const MAX_NOTE = 200

export type TxField = 'amount' | 'date' | 'note' | 'category' | 'wallet' | 'toWallet'
export type TxErrors = Partial<Record<TxField, string>>

export function validateTransaction(
  input: TransactionInput,
  ctx: { wallets: Wallet[]; categories: Category[] },
): TxErrors {
  const e: TxErrors = {}
  if (!['income', 'expense', 'transfer'].includes(input.type)) e.amount = 'Jenis transaksi tidak valid.'

  if (!Number.isInteger(input.amount) || input.amount <= 0) e.amount = 'Nominal harus lebih dari Rp 0.'
  else if (input.amount > MAX_AMOUNT) e.amount = 'Nominal terlalu besar.'

  if (Number.isNaN(new Date(input.date).getTime())) e.date = 'Tanggal tidak valid.'
  if (input.note.length > MAX_NOTE) e.note = `Catatan maksimal ${MAX_NOTE} karakter.`

  if (!ctx.wallets.some((w) => w.id === input.walletId)) {
    e.wallet = input.type === 'transfer' ? 'Pilih dompet asal.' : 'Pilih dompet.'
  }

  if (input.type === 'transfer') {
    if (!ctx.wallets.some((w) => w.id === input.toWalletId)) e.toWallet = 'Pilih dompet tujuan.'
    else if (input.toWalletId === input.walletId) e.toWallet = 'Dompet tujuan harus berbeda dari dompet asal.'
  } else {
    const cat = ctx.categories.find((c) => c.id === input.categoryId)
    if (!cat) e.category = 'Pilih kategori.'
    else if (cat.type !== input.type) e.category = 'Kategori tidak sesuai dengan jenis transaksi.'
  }
  return e
}

export const firstError = (e: TxErrors): string | null => Object.values(e)[0] ?? null
