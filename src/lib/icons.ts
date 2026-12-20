import {
  Baby, Banknote, Bike, Briefcase, Car, Coffee, Gamepad2, Gift, GraduationCap, HeartPulse, House,
  Landmark, PawPrint, PiggyBank, Plane, Shirt, ShoppingCart, Smartphone, Store, Tag, Utensils,
  Wallet, Wrench, Zap, type LucideIcon,
} from 'lucide-react'
import type { IconKey } from '../types'

export const ICONS: Record<IconKey, LucideIcon> = {
  utensils: Utensils, car: Car, cart: ShoppingCart, zap: Zap, phone: Smartphone, wallet: Wallet,
  briefcase: Briefcase, gift: Gift, heart: HeartPulse, game: Gamepad2, school: GraduationCap,
  home: House, cash: Banknote, store: Store, piggy: PiggyBank, plane: Plane, shirt: Shirt,
  coffee: Coffee, tag: Tag, bank: Landmark, bike: Bike, baby: Baby, paw: PawPrint, wrench: Wrench,
}

export const ICON_KEYS = Object.keys(ICONS) as IconKey[]

/** Warna pastel-hangat untuk kategori buatan pengguna. */
export const CATEGORY_COLORS = [
  '#E58A3F', '#D9A520', '#C8465A', '#8D4654', '#B97883', '#4E9F6B', '#3FA7A0', '#5B8DEF', '#9B6FD1',
]
