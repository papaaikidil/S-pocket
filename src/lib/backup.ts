import type { AppState, IconKey } from '../types'
import { ICON_KEYS } from './icons'

export type BackupData = Omit<AppState, 'status'>

export interface BackupFile {
  app: 's-pocket'
  version: 1
  exportedAt: string
  data: BackupData
}

export function createBackup(state: AppState, now = new Date()): BackupFile {
  const { status: _status, ...data } = state
  return { app: 's-pocket', version: 1, exportedAt: now.toISOString(), data }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(new Date(v).getTime())

export class BackupError extends Error {}

/** Validasi ketat: berkas yang rusak tidak boleh menimpa data yang ada. */
export function parseBackup(json: string): BackupData {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new BackupError('Berkas bukan JSON yang valid.')
  }
  if (!isObj(raw) || raw.app !== 's-pocket') throw new BackupError('Ini bukan berkas backup S-pocket.')
  if (raw.version !== 1) throw new BackupError('Versi backup tidak didukung.')
  const d = raw.data
  if (!isObj(d)) throw new BackupError('Isi backup tidak lengkap.')
  for (const k of ['wallets', 'categories', 'transactions', 'budgets', 'goals'] as const) {
    if (!Array.isArray(d[k])) throw new BackupError(`Bagian "${k}" tidak ditemukan.`)
  }
  const wallets = d.wallets as unknown[]
  const categories = d.categories as unknown[]
  const transactions = d.transactions as unknown[]
  const budgets = d.budgets as unknown[]
  const goals = d.goals as unknown[]

  const walletIds = new Set<string>()
  for (const w of wallets) {
    if (!isObj(w) || !isStr(w.id) || !isStr(w.name) || !isInt(w.openingBalance) || !['cash', 'bank', 'ewallet', 'other'].includes(String(w.kind)))
      throw new BackupError('Data dompet tidak valid.')
    if (w.excludeFromTotal !== undefined && typeof w.excludeFromTotal !== 'boolean') throw new BackupError('Data dompet tidak valid.')
    walletIds.add(w.id)
  }
  const catIds = new Set<string>()
  for (const c of categories) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.name) || !isStr(c.color) || !['income', 'expense'].includes(String(c.type)) || !ICON_KEYS.includes(c.icon as IconKey))
      throw new BackupError('Data kategori tidak valid.')
    catIds.add(c.id)
  }
  const debtIds = new Set<string>()
  const rawDebts = Array.isArray(d.debts) ? (d.debts as unknown[]) : []
  for (const x of rawDebts) {
    if (!isObj(x) || !isStr(x.id) || !['hutang', 'piutang'].includes(String(x.kind)) || typeof x.party !== 'string' || !isInt(x.amount) || x.amount <= 0 || !isDate(x.date) || typeof x.note !== 'string')
      throw new BackupError('Data hutang piutang tidak valid.')
    if ((x.walletId !== undefined && !(isStr(x.walletId) && walletIds.has(x.walletId))) || (x.counterWalletId !== undefined && !(isStr(x.counterWalletId) && walletIds.has(x.counterWalletId))))
      throw new BackupError('Hutang piutang merujuk dompet yang tidak ada.')
    debtIds.add(x.id)
  }
  for (const t of transactions) {
    if (!isObj(t) || !isStr(t.id) || !['income', 'expense', 'transfer'].includes(String(t.type)) || !isInt(t.amount) || t.amount <= 0 || !isDate(t.date) || typeof t.note !== 'string' || !isStr(t.walletId) || !walletIds.has(t.walletId))
      throw new BackupError('Data transaksi tidak valid.')
    if (t.type === 'transfer') {
      if (t.toWalletId === undefined && isStr(t.goalId)) { /* kontribusi target tanpa dompet tujuan */ }
      else if (!isStr(t.toWalletId) || !walletIds.has(t.toWalletId)) throw new BackupError('Transfer merujuk dompet yang tidak ada.')
    } else if (isStr(t.debtId)) {
      if (!debtIds.has(t.debtId)) throw new BackupError('Transaksi merujuk hutang piutang yang tidak ada.')
    } else if (!isStr(t.categoryId) || !catIds.has(t.categoryId)) throw new BackupError('Transaksi merujuk kategori yang tidak ada.')
  }
  for (const b of budgets) {
    if (!isObj(b) || !isStr(b.id) || !isStr(b.categoryId) || !catIds.has(b.categoryId) || !isInt(b.limit) || b.limit <= 0 || !['weekly', 'monthly'].includes(String(b.period)))
      throw new BackupError('Data anggaran tidak valid.')
  }
  for (const g of goals) {
    if (!isObj(g) || !isStr(g.id) || !isStr(g.name) || !isInt(g.target) || g.target <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(g.targetDate)) || !ICON_KEYS.includes(g.icon as IconKey))
      throw new BackupError('Data target tabungan tidak valid.')
    if (g.manual !== undefined && (!Array.isArray(g.manual) || g.manual.some((m: unknown) => !isObj(m) || !isStr(m.id) || !isInt(m.amount) || m.amount <= 0 || !isStr(m.date) || typeof m.note !== 'string')))
      throw new BackupError('Data target tabungan tidak valid.')
  }
  const p = d.profile
  const photo = isObj(p) && typeof p.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(p.photo) && p.photo.length <= 300_000 ? p.photo : undefined
  const profile = isObj(p) && isStr(p.name) ? { name: p.name, email: typeof p.email === 'string' ? p.email : '', ...(photo ? { photo } : {}) } : { name: 'Pengguna', email: '' }
  return { wallets, categories, transactions, budgets, goals, debts: rawDebts, profile } as BackupData
}
