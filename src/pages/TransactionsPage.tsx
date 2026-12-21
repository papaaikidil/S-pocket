import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Receipt, Search, SearchX, X } from 'lucide-react'
import { useAppState, useNow } from '../hooks/useAppState'
import { useUi } from '../context/UiContext'
import { getRange, groupLabel, inRange, startOfDay, toDateInput, type Range } from '../lib/dates'
import { sumFlow } from '../lib/finance'
import { describeTransaction } from '../lib/describe'
import { Card } from '../components/ui/Card'
import { Chip, SelectPill } from '../components/ui/Controls'
import { Button } from '../components/ui/Button'
import { EmptyState, Skeleton } from '../components/ui/States'
import { Money } from '../components/ui/Money'
import { TransactionItem } from '../components/features/TransactionItem'
import type { Transaction } from '../types'

type TypeFilter = 'all' | 'income' | 'expense' | 'transfer'
type RangeFilter = 'all' | 'today' | 'week' | 'month' | 'last_month' | 'year'

const RANGE_OPTIONS: Array<{ value: RangeFilter; label: string }> = [
  { value: 'today', label: 'Hari Ini' },
  { value: 'week', label: 'Minggu Ini' },
  { value: 'month', label: 'Bulan Ini' },
  { value: 'last_month', label: 'Bulan Lalu' },
  { value: 'year', label: 'Tahun Ini' },
  { value: 'all', label: 'Semua Waktu' },
]

function rangeOf(f: RangeFilter, now: Date): Range | null {
  switch (f) {
    case 'all': return null
    case 'today': return getRange('day', now)
    case 'week': return getRange('week', now)
    case 'month': return getRange('month', now)
    case 'year': return getRange('year', now)
    case 'last_month': return getRange('month', new Date(now.getFullYear(), now.getMonth() - 1, 1))
  }
}

export default function TransactionsPage() {
  const s = useAppState()
  const now = useNow()
  const { openAdd } = useUi()
  const [q, setQ] = useState('')
  const [type, setType] = useState<TypeFilter>('all')
  const [range, setRange] = useState<RangeFilter>('month')
  const [category, setCategory] = useState('all')
  const [wallet, setWallet] = useState('all')

  const active = useMemo(() => s.transactions.filter((t) => !t.voidedAt), [s.transactions])

  const filtered = useMemo(() => {
    const r = rangeOf(range, now)
    const query = q.trim().toLowerCase()
    const digits = query.replace(/\D/g, '')
    return active
      .filter((t) => {
        if (type !== 'all' && t.type !== type) return false
        if (r && !inRange(t.date, r)) return false
        if (category !== 'all' && t.categoryId !== category) return false
        if (wallet !== 'all' && t.walletId !== wallet && t.toWalletId !== wallet) return false
        if (!query) return true
        const v = describeTransaction(t, s)
        const hay = `${v.title} ${v.subtitle} ${t.note}`.toLowerCase()
        return hay.includes(query) || (digits.length > 0 && String(t.amount).includes(digits))
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [active, s, q, type, range, category, wallet, now])

  const flow = sumFlow(filtered)
  const groups = useMemo(() => {
    const map = new Map<string, { date: Date; items: Transaction[] }>()
    for (const t of filtered) {
      const d = new Date(t.date)
      const key = toDateInput(d)
      const g = map.get(key) ?? { date: startOfDay(d), items: [] }
      g.items.push(t)
      map.set(key, g)
    }
    return [...map.values()]
  }, [filtered])

  const categoryOptions = [
    { value: 'all', label: 'Semua Kategori' },
    ...s.categories
      .filter((c) => (type === 'income' ? c.type === 'income' : type === 'expense' ? c.type === 'expense' : type === 'all'))
      .map((c) => ({ value: c.id, label: c.name })),
  ]
  const walletOptions = [
    { value: 'all', label: 'Semua Dompet' },
    ...s.wallets.map((w) => ({ value: w.id, label: w.archived ? `${w.name} (arsip)` : w.name })),
  ]
  const filtersActive = q !== '' || type !== 'all' || range !== 'month' || category !== 'all' || wallet !== 'all'
  const reset = () => { setQ(''); setType('all'); setRange('month'); setCategory('all'); setWallet('all') }
  const changeType = (t: TypeFilter) => {
    setType(t)
    const cat = s.categories.find((c) => c.id === category)
    if (cat && (t === 'transfer' || (t !== 'all' && cat.type !== t))) setCategory('all')
  }

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Transaksi</h1>

      <div className="relative">
        <Search size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari transaksi…"
          aria-label="Cari transaksi"
          className="min-h-12 w-full rounded-2xl border border-line bg-surface pl-11 pr-11 text-base outline-none placeholder:text-muted/70 focus:border-primary-soft [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button aria-label="Hapus pencarian" onClick={() => setQ('')} className="press absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted">
            <X size={18} />
          </button>
        )}
      </div>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:px-0">
        {([['all', 'Semua'], ['income', 'Pemasukan'], ['expense', 'Pengeluaran'], ['transfer', 'Transfer']] as const).map(([v, l]) => (
          <Chip key={v} active={type === v} onClick={() => changeType(v)}>{l}</Chip>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <SelectPill label="Filter tanggal" value={range} onChange={(v) => setRange(v as RangeFilter)} options={RANGE_OPTIONS} />
        {type !== 'transfer' && <SelectPill label="Filter kategori" value={category} onChange={setCategory} options={categoryOptions} />}
        {s.wallets.length > 1 && <SelectPill label="Filter dompet" value={wallet} onChange={setWallet} options={walletOptions} />}
        {filtersActive && <button onClick={reset} className="press min-h-9 rounded-full px-3 text-sm font-semibold text-accent">Atur ulang</button>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Card className="!p-3.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-income-bg text-income"><ArrowDownLeft size={14} /></span>Pemasukan</p>
          <Money value={flow.income} className="mt-1 block truncate text-lg font-bold text-income" />
        </Card>
        <Card className="!p-3.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-expense-bg text-expense"><ArrowUpRight size={14} /></span>Pengeluaran</p>
          <Money value={flow.expense} className="mt-1 block truncate text-lg font-bold text-expense" />
        </Card>
      </div>

      <h2 className="mb-2 mt-6 text-lg font-bold">Daftar Transaksi <span className="text-sm font-medium text-muted">({filtered.length})</span></h2>

      {s.status === 'loading' ? (
        <div className="space-y-3" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
      ) : active.length === 0 ? (
        <Card><EmptyState icon={Receipt} title="Belum ada transaksi" text="Mulai catat pemasukan dan pengeluaranmu. Cukup beberapa ketukan." action={<Button onClick={() => openAdd()}>Catat Transaksi Pertama</Button>} /></Card>
      ) : groups.length === 0 ? (
        <Card><EmptyState icon={SearchX} title="Tidak ada hasil" text="Tidak ada transaksi yang cocok dengan pencarian atau filter ini." action={<Button variant="soft" onClick={reset}>Atur Ulang Filter</Button>} /></Card>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={toDateInput(g.date)} aria-label={groupLabel(g.date, now)}>
              <h3 className="mb-1 rounded-xl bg-peach/60 px-3 py-1.5 text-xs font-semibold text-muted">{groupLabel(g.date, now)}</h3>
              <Card className="!p-2"><div className="divide-y divide-line">{g.items.map((t) => <TransactionItem key={t.id} tx={t} />)}</div></Card>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
