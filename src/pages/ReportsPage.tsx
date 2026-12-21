import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, HeartPulse, SlidersHorizontal, TrendingDown, TrendingUp } from 'lucide-react'
import { useAppState, useNow } from '../hooks/useAppState'
import { getRange, periodLabel, shiftAnchor } from '../lib/dates'
import { buildBuckets, expenseByCategory, expenseByWallet, financialSummary, pctChange, sumFlow, totalBalance, countedTransactions, type Slice } from '../lib/finance'
import { formatPercent, formatRupiah } from '../lib/format'
import { Card, SectionHeader } from '../components/ui/Card'
import { Segmented, PickerField, Field } from '../components/ui/Controls'
import { Button } from '../components/ui/Button'
import { Overlay } from '../components/ui/Overlay'
import { ProgressBar } from '../components/ui/Progress'
import { AreaChart, Legend } from '../components/charts/FlowCharts'
import { DonutChart } from '../components/charts/DonutChart'
import type { Period } from '../types'

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'day', label: 'Harian' },
  { value: 'week', label: 'Mingguan' },
  { value: 'month', label: 'Bulanan' },
  { value: 'year', label: 'Tahunan' },
]
const PREV_LABEL: Record<Period, string> = { day: 'kemarin', week: 'minggu lalu', month: 'bulan lalu', year: 'tahun lalu' }

function Delta({ cur, prev, goodWhenUp, label }: { cur: number; prev: number; goodWhenUp: boolean; label: string }) {
  const p = pctChange(cur, prev)
  if (p === null) return <p className="text-xs text-muted">Belum ada data {label}</p>
  const up = p >= 0
  const good = up === goodWhenUp
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <p className={`flex items-center gap-1 text-xs font-medium ${Math.abs(p) < 0.05 ? 'text-muted' : good ? 'text-income' : 'text-expense'}`}>
      <Icon size={13} /> {formatPercent(Math.abs(p))} vs {label}
    </p>
  )
}

function topWithRest(slices: Slice[], max = 5): Slice[] {
  if (slices.length <= max) return slices
  const head = slices.slice(0, max)
  const rest = slices.slice(max)
  const amount = rest.reduce((a, x) => a + x.amount, 0)
  const percent = rest.reduce((a, x) => a + x.percent, 0)
  return [...head, { id: 'rest', label: `Lainnya (${rest.length})`, color: '#B9B0B2', amount, percent }]
}

export default function ReportsPage() {
  const s = useAppState()
  const now = useNow()
  const [period, setPeriod] = useState<Period>('month')
  const [anchor, setAnchor] = useState(now)
  const [walletId, setWalletId] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)

  const range = getRange(period, anchor)
  const prevRange = getRange(period, shiftAnchor(period, anchor, -1))
  const isCurrent = range.end.getTime() > now.getTime()

  const data = useMemo(() => {
    const txs = walletId ? s.transactions : countedTransactions(s)
    const flow = sumFlow(txs, range, walletId || undefined)
    const prev = sumFlow(txs, prevRange, walletId || undefined)
    const buckets = buildBuckets(txs, period, anchor, walletId || undefined)
    const cats = expenseByCategory(txs, s.categories, range, walletId || undefined)
    const wallets = expenseByWallet(txs, s.wallets, range)
    const opening = totalBalance(s, range.start, walletId || undefined)
    const closing = totalBalance(s, range.end, walletId || undefined)
    return { flow, prev, buckets, cats, wallets, opening, closing }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, period, anchor, walletId])

  const { flow, prev } = data
  const summary = financialSummary(flow)
  const transferNet = data.closing - data.opening - (flow.income - flow.expense)
  const slices = topWithRest(data.cats)
  const walletName = s.wallets.find((w) => w.id === walletId)?.name

  const changePeriod = (p: Period) => { setPeriod(p); setAnchor(now) }
  const message =
    summary.tone === 'empty' ? 'Belum ada transaksi pada periode ini.'
    : summary.tone === 'bad' ? `Pengeluaran melebihi pemasukan sebesar ${formatRupiah(Math.abs(summary.net))}. Coba tinjau kategori pengeluaran terbesar.`
    : summary.tone === 'good' ? `Bagus! Kamu menyisihkan ${formatPercent(summary.savingsRate ?? 0, 0)} dari pemasukan (${formatRupiah(summary.net)}).`
    : `Kamu menyisihkan ${formatPercent(summary.savingsRate ?? 0, 0)} dari pemasukan. Patokan umum yang sehat sekitar 20%.`
  const toneClass = { good: 'bg-income-bg text-income', ok: 'bg-transfer-bg text-transfer', bad: 'bg-expense-bg text-expense', empty: 'bg-peach text-accent' }[summary.tone]

  return (
    <div>
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Laporan</h1>
        <Button variant={walletId ? 'soft' : 'outline'} size="sm" icon={<SlidersHorizontal size={16} />} onClick={() => setFilterOpen(true)}>
          {walletName ?? 'Filter'}
        </Button>
      </header>

      <Segmented label="Periode laporan" value={period} onChange={changePeriod} options={PERIODS} />

      <div className="mt-3 flex items-center justify-between rounded-2xl border border-line bg-surface px-2 py-1">
        <button aria-label="Periode sebelumnya" onClick={() => setAnchor(shiftAnchor(period, anchor, -1))} className="press grid h-10 w-10 place-items-center rounded-full"><ChevronLeft size={22} /></button>
        <p className="font-bold">{periodLabel(period, anchor)}</p>
        <button aria-label="Periode berikutnya" disabled={isCurrent} onClick={() => setAnchor(shiftAnchor(period, anchor, 1))} className="press grid h-10 w-10 place-items-center rounded-full disabled:opacity-30"><ChevronRight size={22} /></button>
      </div>

      <div className="mt-4 space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Card className="min-w-0 !p-3.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold"><span className="grid h-7 w-7 place-items-center rounded-full bg-income-bg text-income"><ArrowDownLeft size={16} /></span>Pemasukan</p>
              <p className="tabular mt-2 truncate text-lg font-bold text-income">{formatRupiah(flow.income)}</p>
              <Delta cur={flow.income} prev={prev.income} goodWhenUp label={PREV_LABEL[period]} />
            </Card>
            <Card className="min-w-0 !p-3.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold"><span className="grid h-7 w-7 place-items-center rounded-full bg-expense-bg text-expense"><ArrowUpRight size={16} /></span>Pengeluaran</p>
              <p className="tabular mt-2 truncate text-lg font-bold text-expense">{formatRupiah(flow.expense)}</p>
              <Delta cur={flow.expense} prev={prev.expense} goodWhenUp={false} label={PREV_LABEL[period]} />
            </Card>
          </div>

          <Card>
            <SectionHeader title="Arus Kas" action={<Legend />} />
            <AreaChart key={`${period}-${anchor.getTime()}-${walletId}`} buckets={data.buckets} />
          </Card>

          <Card>
            <SectionHeader title="Ringkasan" subtitle={walletName ? `Dompet: ${walletName}` : 'Semua dompet'} />
            <dl className="divide-y divide-line text-sm">
              {([
                ['Saldo Awal', data.opening, ''],
                ['Total Pemasukan', flow.income, 'text-income'],
                ['Total Pengeluaran', flow.expense, 'text-expense'],
                ...(transferNet !== 0 ? [['Transfer Bersih', transferNet, 'text-transfer']] : []),
              ] as Array<[string, number, string]>).map(([k, v, c]) => (
                <div key={k} className="flex justify-between py-2.5"><dt className="text-muted">{k}</dt><dd className={`tabular font-semibold ${c}`}>{formatRupiah(v)}</dd></div>
              ))}
              <div className="flex justify-between py-2.5"><dt className="font-bold">Saldo Akhir</dt><dd className="tabular font-bold text-accent">{formatRupiah(data.closing)}</dd></div>
            </dl>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <SectionHeader title="Pengeluaran per Kategori" />
            {slices.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Belum ada pengeluaran pada periode ini.</p>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
                <DonutChart slices={data.cats} total={flow.expense} />
                <ul className="min-w-[10rem] flex-1 space-y-2.5">
                  {slices.map((sl) => (
                    <li key={sl.id} className="flex items-center gap-2.5 text-sm">
                      <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: sl.color }} />
                      <span className="min-w-0 flex-1 truncate">{sl.label}</span>
                      <span className="tabular shrink-0 font-semibold">{formatPercent(Math.round(sl.percent), 0)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader title="Pengeluaran per Dompet" />
            {data.wallets.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">Belum ada pengeluaran pada periode ini.</p>
            ) : (
              <ul className="space-y-3.5">
                {data.wallets.map((w) => (
                  <li key={w.id}>
                    <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{w.label}</span><span className="tabular text-muted">{formatRupiah(w.amount)} · {Math.round(w.percent)}%</span></div>
                    <ProgressBar pct={w.percent} tone="goal" label={`Pengeluaran dompet ${w.label}`} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionHeader title="Perbandingan Periode" subtitle={`Dibanding ${PREV_LABEL[period]}`} />
            <div className="overflow-hidden rounded-2xl border border-line text-sm">
              <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 bg-peach/60 px-3 py-2 text-xs font-semibold text-muted"><span /><span className="text-right">Sekarang</span><span className="text-right">Sebelumnya</span></div>
              {([['Pemasukan', flow.income, prev.income], ['Pengeluaran', flow.expense, prev.expense], ['Selisih', flow.income - flow.expense, prev.income - prev.expense]] as const).map(([k, a, b]) => (
                <div key={k} className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-t border-line px-3 py-2.5 text-[13px]"><span className="font-semibold">{k}</span><span className="tabular whitespace-nowrap text-right">{formatRupiah(a)}</span><span className="tabular whitespace-nowrap text-right text-muted">{formatRupiah(b)}</span></div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex items-start gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${toneClass}`}><HeartPulse size={20} /></span>
              <div>
                <h2 className="font-bold">Kondisi Keuangan</h2>
                <p className="mt-1 text-sm text-muted">{message}</p>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Overlay open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter Laporan">
        <div className="space-y-4">
          <Field label="Dompet" htmlFor="rep-wallet" hint="Laporan hanya menghitung transaksi dari dompet yang dipilih.">
            <PickerField id="rep-wallet" value={walletId || 'all'} onChange={(v) => setWalletId(v === 'all' ? '' : v)} placeholder="Semua dompet"
              options={[{ value: 'all', label: 'Semua dompet' }, ...s.wallets.map((w) => ({ value: w.id, label: w.name }))]} />
          </Field>
          <Button full onClick={() => setFilterOpen(false)}>Terapkan</Button>
        </div>
      </Overlay>
    </div>
  )
}
