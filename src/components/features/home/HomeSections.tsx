import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Bell, Eye, EyeOff, PiggyBank, Receipt, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useAppState, useNow } from '../../../hooks/useAppState'
import { usePrefs } from '../../../context/PrefsContext'
import { useUi } from '../../../context/UiContext'
import { budgetOverview, budgetUsage, buildBuckets, goalProgress, monthChange, sumFlow, totalBalance } from '../../../lib/finance'
import { formatDateLong, getRange } from '../../../lib/dates'
import { formatPercent, formatRupiah, MASKED } from '../../../lib/format'
import { CountUpMoney, Money } from '../../ui/Money'
import { Card, SectionHeader } from '../../ui/Card'
import { Button } from '../../ui/Button'
import { CategoryBadge } from '../../ui/CategoryBadge'
import { ProgressBar, STATUS_LABEL, STATUS_TEXT } from '../../ui/Progress'
import { Segmented } from '../../ui/Controls'
import { EmptyState, Skeleton } from '../../ui/States'
import { BarChart, Legend } from '../../charts/FlowCharts'
import { TransactionItem } from '../TransactionItem'
import { useBudgetAlerts } from '../Notifications'
import { ICONS } from '../../../lib/icons'

export function HomeHeader() {
  const s = useAppState()
  const now = useNow()
  const { openNotifications } = useUi()
  const alerts = useBudgetAlerts()
  const initial = s.profile.name.trim().charAt(0).toUpperCase() || 'S'
  return (
    <header className="mb-5 flex items-center gap-3">
      <Link to="/lainnya/profil" aria-label="Profil" className="press grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-soft to-primary text-lg font-bold text-white">
        {initial}
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">Assalamu'alaikum,</p>
        <h1 className="truncate text-xl font-bold leading-tight">{s.profile.name} <span aria-hidden>👋</span></h1>
        <p className="text-xs text-muted">{formatDateLong(now)}</p>
      </div>
      <button
        aria-label={alerts.length ? `Notifikasi, ${alerts.length} peringatan anggaran` : 'Notifikasi'}
        onClick={openNotifications}
        className="press relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-surface"
      >
        <Bell size={21} />
        {alerts.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-expense px-1 text-[11px] font-bold text-white anim-pop">{alerts.length}</span>
        )}
      </button>
    </header>
  )
}

export function BalanceCard() {
  const s = useAppState()
  const now = useNow()
  const { hideBalance, setHideBalance } = usePrefs()
  const total = totalBalance(s)
  const change = monthChange(s, now)
  const up = change.amount >= 0
  const Trend = up ? TrendingUp : TrendingDown
  return (
    <section
      className="relative overflow-hidden rounded-[24px] p-5 text-white shadow-[0_12px_30px_rgba(141,70,84,0.28)]"
      style={{ background: 'linear-gradient(135deg, var(--hero-from), var(--hero-to))' }}
      aria-label="Total saldo"
    >
      <Wallet className="pointer-events-none absolute -bottom-3 -right-3 text-white/15" size={132} strokeWidth={1.4} aria-hidden />
      <div className="relative flex items-center justify-between">
        <p className="text-sm font-medium text-white/85">Total Saldo</p>
        <button
          aria-label={hideBalance ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
          aria-pressed={hideBalance}
          onClick={() => setHideBalance(!hideBalance)}
          className="press grid h-9 w-9 place-items-center rounded-full bg-white/15"
        >
          {hideBalance ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      <CountUpMoney id="home-balance" value={total} maskable className="relative mt-1 block text-[32px] font-bold leading-tight" />
      <p className="relative mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/18 px-3 py-1.5 text-sm font-medium">
        <Trend size={16} className="shrink-0" />
        <span className="tabular truncate">
          {hideBalance ? MASKED : `${formatRupiah(change.amount, { sign: true })}${change.percent !== null ? ` (${formatPercent(Math.abs(change.percent))})` : ''}`}
        </span>
        <span className="shrink-0 text-white/80">vs bulan lalu</span>
      </p>
    </section>
  )
}

export function SummaryCards() {
  const s = useAppState()
  const now = useNow()
  const flow = sumFlow(s.transactions, getRange('month', now))
  const items = [
    { label: 'Pemasukan', value: flow.income, icon: ArrowDownLeft, tone: 'bg-income-bg text-income', amount: 'text-income' },
    { label: 'Pengeluaran', value: flow.expense, icon: ArrowUpRight, tone: 'bg-expense-bg text-expense', amount: 'text-expense' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((i) => (
        <Card key={i.label} className="min-w-0 !p-3.5">
          <div className="flex items-center gap-2">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${i.tone}`}><i.icon size={17} /></span>
            <span className="truncate text-sm font-semibold">{i.label}</span>
          </div>
          <Money value={i.value} className={`mt-2 block truncate text-lg font-bold ${i.amount}`} />
          <p className="text-xs text-muted">Bulan ini</p>
        </Card>
      ))}
    </div>
  )
}

export function CashFlowCard() {
  const s = useAppState()
  const now = useNow()
  const [mode, setMode] = useState<'week' | 'month'>('month')
  const buckets = buildBuckets(s.transactions, mode, now)
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold">Arus Kas</h2>
        <div className="w-52 max-w-[60%]">
          <Segmented label="Periode arus kas" value={mode} onChange={setMode} options={[{ value: 'week', label: 'Mingguan' }, { value: 'month', label: 'Bulanan' }]} />
        </div>
      </div>
      <div className="mb-2"><Legend /></div>
      <BarChart buckets={buckets} />
    </Card>
  )
}

export function BudgetCard() {
  const s = useAppState()
  const now = useNow()
  const overview = budgetOverview(s.budgets, s.transactions, now)
  const rows = s.budgets
    .map((b) => ({ b, u: budgetUsage(b, s.transactions, now), c: s.categories.find((x) => x.id === b.categoryId) }))
    .filter((r) => r.c)
    .sort((a, b) => b.u.pct - a.u.pct)
    .slice(0, 3)
  const over = overview.remaining < 0
  return (
    <Card>
      <SectionHeader title="Anggaran" to="/lainnya/anggaran" subtitle={s.budgets.length ? `${rows.length} dari ${s.budgets.length} anggaran` : undefined} />
      {rows.length === 0 ? (
        <EmptyState icon={PiggyBank} title="Belum ada anggaran" text="Atur batas pengeluaran per kategori agar tidak boncos." action={<Link to="/lainnya/anggaran"><Button size="sm">Atur Anggaran</Button></Link>} />
      ) : (
        <>
          {overview.limit > 0 && (
            <div className="mb-4 rounded-2xl bg-peach/60 px-4 py-3">
              <p className="text-xs font-medium text-muted">Sisa anggaran bulan ini</p>
              <p className={`tabular text-xl font-bold ${over ? 'text-expense' : ''}`}>{formatRupiah(overview.remaining)}</p>
              <p className="text-xs text-muted">dari {formatRupiah(overview.limit)} · terpakai {formatRupiah(overview.spent)}</p>
            </div>
          )}
          <ul className="space-y-4">
            {rows.map(({ b, u, c }) => (
              <li key={b.id}>
                <div className="flex items-center gap-3">
                  <CategoryBadge icon={c!.icon} color={c!.color} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c!.name}</p>
                    <p className="tabular truncate text-xs text-muted">{formatRupiah(u.spent)} / {formatRupiah(b.limit)}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-bold ${STATUS_TEXT[u.status]}`}>{Math.round(u.pct)}%</p>
                    {u.status !== 'normal' && <p className={`text-[11px] ${STATUS_TEXT[u.status]}`}>{STATUS_LABEL[u.status]}</p>}
                  </div>
                </div>
                <div className="mt-2"><ProgressBar pct={u.pct} tone={u.status} label={`Penggunaan anggaran ${c!.name}`} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

export function GoalsCard() {
  const s = useAppState()
  const now = useNow()
  const rows = s.goals.slice(0, 2).map((g) => ({ g, p: goalProgress(g, s.transactions, now) }))
  return (
    <Card>
      <SectionHeader title="Target Tabungan" to="/lainnya/target" />
      {rows.length === 0 ? (
        <EmptyState icon={Target} title="Belum ada target" text="Buat target tabungan, lalu cicil sedikit demi sedikit." action={<Link to="/lainnya/target"><Button size="sm">Buat Target</Button></Link>} />
      ) : (
        <ul className="space-y-4">
          {rows.map(({ g, p }) => {
            const Icon = ICONS[g.icon]
            return (
              <li key={g.id}>
                <Link to={`/lainnya/target/${g.id}`} className="press-card block rounded-2xl">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-peach text-accent"><Icon size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{g.name}</p>
                      <p className="tabular truncate text-xs text-muted">{formatRupiah(p.saved)} / {formatRupiah(g.target)}</p>
                    </div>
                    <p className="text-sm font-bold text-accent">{Math.round(p.pct)}%</p>
                  </div>
                  <div className="mt-2"><ProgressBar pct={p.pct} tone="goal" label={`Kemajuan target ${g.name}`} /></div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

export function RecentCard() {
  const s = useAppState()
  const { openAdd } = useUi()
  const recent = s.transactions.filter((t) => !t.voidedAt).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5)
  return (
    <Card>
      <SectionHeader title="Transaksi Terbaru" to="/transaksi" />
      {recent.length === 0 ? (
        <EmptyState icon={Receipt} title="Belum ada transaksi" text="Catat pemasukan atau pengeluaran pertamamu." action={<Button size="sm" onClick={() => openAdd()}>Catat Transaksi</Button>} />
      ) : (
        <div className="-my-1 divide-y divide-line">
          {recent.map((t) => <TransactionItem key={t.id} tx={t} when="date" />)}
        </div>
      )}
    </Card>
  )
}

export function HomeSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-36 w-full !rounded-[24px]" />
      <div className="grid grid-cols-2 gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      <Skeleton className="h-60 w-full" />
    </div>
  )
}
