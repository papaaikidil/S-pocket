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
  createdAt: string
}

export interface Budget {
  id: string
  categoryId: string
  limit: number
  period: BudgetPeriod
}

export interface Goal {
  id: string
  name: string
  target: number
  /** yyyy-mm-dd */
  targetDate: string
  icon: IconKey
  createdAt: string
}

export interface Profile {
  name: string
  email: string
}

export interface AppState {
  status: 'loading' | 'ready'
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
  goals: Goal[]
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
