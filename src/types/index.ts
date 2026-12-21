export type TxType = 'income' | 'expense' | 'transfer'
export type CategoryType = 'income' | 'expense'
export type WalletKind = 'cash' | 'bank' | 'ewallet' | 'other'
export type BudgetPeriod = 'weekly' | 'monthly'
export type BudgetStatus = 'normal' | 'warning' | 'danger'

export type IconKey =
  | 'utensils' | 'car' | 'cart' | 'zap' | 'phone' | 'wallet' | 'briefcase' | 'gift'
  | 'heart' | 'game' | 'school' | 'home' | 'cash' | 'store' | 'piggy' | 'plane'
  | 'shirt' | 'coffee' | 'tag' | 'bank' | 'bike' | 'baby' | 'paw' | 'wrench'

/** Nominal selalu bilangan bulat rupiah (bukan float). */
export interface Wallet {
  id: string
  name: string
  kind: WalletKind
  openingBalance: number
  archived?: boolean
  /** true: saldo dan arus kas dompet ini tidak dihitung di total (Beranda, Laporan, total Dompet). */
  excludeFromTotal?: boolean
}

export interface Category {
  id: string
  name: string
  type: CategoryType
  color: string
  icon: IconKey
  archived?: boolean
}

export interface Transaction {
  id: string
  type: TxType
  amount: number
  /** ISO 8601 */
  date: string
  note: string
  categoryId?: string
  walletId: string
  /** Hanya untuk transfer */
  toWalletId?: string
  /** Kontribusi target tabungan = transfer yang terhubung ke target */
  goalId?: string
  /** Transaksi yang dibatalkan (reversal) tidak dihitung dan tidak ditampilkan. */
  voidedAt?: string
  /** Edit = membatalkan transaksi lama lalu membuat yang baru. */
  replacesId?: string
  /** Transaksi milik Hutang Piutang: ikut mengubah saldo dompet, tetapi bukan pemasukan/pengeluaran biasa. */
  debtId?: string
  debtRole?: 'principal' | 'payment'
  createdAt: string
}

export interface Budget {
  id: string
  categoryId: string
  limit: number
  period: BudgetPeriod
}

/** Tambahan tabungan manual: dicatat langsung ke target, tanpa mengambil dari dompet mana pun. */
export interface GoalManualEntry {
  id: string
  amount: number
  /** ISO */
  date: string
  note: string
}

export interface Goal {
  id: string
  name: string
  target: number
  /** yyyy-mm-dd */
  targetDate: string
  icon: IconKey
  createdAt: string
  manual?: GoalManualEntry[]
}

export type DebtKind = 'hutang' | 'piutang'

/**
 * Catatan hutang/piutang. Pergerakan uangnya dicatat sebagai transaksi bertanda `debtId`
 * (pokok + cicilan), jadi saldo dompet selalu konsisten dan tidak dihitung sebagai pemasukan/pengeluaran.
 *  - hutang  = saya berutang ke orang lain
 *  - piutang = orang lain berutang ke saya
 *  - antar dompet sendiri: `counterWalletId` terisi, `walletId` = dompet peminjam, `party` kosong (selalu 'hutang').
 */
export interface Debt {
  id: string
  kind: DebtKind
  party: string
  walletId?: string
  counterWalletId?: string
  amount: number
  /** ISO 8601 */
  date: string
  /** yyyy-mm-dd */
  dueDate?: string
  note: string
  createdAt: string
  voidedAt?: string
}

export interface Profile {
  name: string
  email: string
  /** Foto profil: data URL JPEG kecil, tersimpan di perangkat dan ikut backup. */
  photo?: string
}

export interface AppState {
  status: 'loading' | 'ready'
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
  goals: Goal[]
  debts: Debt[]
  profile: Profile
}

export interface TransactionInput {
  type: TxType
  amount: number
  date: string
  note: string
  categoryId?: string
  walletId: string
  toWalletId?: string
  goalId?: string
}

export type Period = 'day' | 'week' | 'month' | 'year'
