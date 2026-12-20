import { Banknote, Landmark, Smartphone, Wallet, type LucideIcon } from 'lucide-react'
import type { WalletKind } from '../types'

export const WALLET_KINDS: Array<{ value: WalletKind; label: string; icon: LucideIcon; color: string }> = [
  { value: 'cash', label: 'Uang Tunai', icon: Banknote, color: '#4E9F6B' },
  { value: 'bank', label: 'Rekening Bank', icon: Landmark, color: '#5B8DEF' },
  { value: 'ewallet', label: 'E-Wallet', icon: Smartphone, color: '#E58A3F' },
  { value: 'other', label: 'Dompet Lainnya', icon: Wallet, color: '#8D4654' },
]
export const walletKind = (k: WalletKind) => WALLET_KINDS.find((x) => x.value === k) ?? WALLET_KINDS[3]!
