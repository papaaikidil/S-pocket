import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, HandCoins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { debtPaid, debtPayments, debtRemaining, debtStatus, debtTotals, isSelfDebt, type DebtStatus } from '../lib/debts'
import { walletBalance } from '../lib/finance'
import { dateInputToIso, formatDateShort, isValidDateInput, toDateInput } from '../lib/dates'
import { formatRupiah } from '../lib/format'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, SectionHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Overlay } from '../components/ui/Overlay'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/States'
import { AmountInput, Field, PickerField, Segmented, TextInput } from '../components/ui/Controls'
import { ProgressBar } from '../components/ui/Progress'
import type { AppState, Debt } from '../types'

type Mode = 'hutang' | 'piutang' | 'self'
type Filter = 'aktif' | 'lunas' | 'semua'

const STATUS_BADGE: Record<DebtStatus, { label: string; cls: string }> = {
  lunas: { label: 'Lunas', cls: 'bg-income/15 text-income' },
  terlambat: { label: 'Lewat jatuh tempo', cls: 'bg-expense/15 text-expense' },
  berjalan: { label: 'Berjalan', cls: 'bg-peach text-accent' },
}

const walletName = (s: Pick<AppState, 'wallets'>, id?: string) => s.wallets.find((w) => w.id === id)?.name ?? 'Dompet'
const todayInput = () => toDateInput(new Date())

/** Judul satu catatan: "Budi" atau "Dompet BCA ← Uang Tunai". */
function debtTitle(s: Pick<AppState, 'wallets'>, d: Debt) {
  return isSelfDebt(d) ? `${walletName(s, d.walletId)} ← ${walletName(s, d.counterWalletId)}` : d.party
}
function debtCaption(d: Debt) {
  if (isSelfDebt(d)) return 'Pinjaman antar dompet sendiri'
  return d.kind === 'hutang' ? 'Saya berutang' : 'Dia berutang ke saya'
}

function DebtForm({ onDone }: { onDone: (id: string) => void }) {
  const s = useAppState()
  const toast = useToast()
  const wallets = s.wallets.filter((w) => !w.archived)
  const [mode, setMode] = useState<Mode>('hutang')
  const [party, setParty] = useState('')
  const [amount, setAmount] = useState(0)
  const [date, setDate] = useState(todayInput())
  const [due, setDue] = useState('')
  const [note, setNote] = useState('')
  const [wallet, setWallet] = useState(wallets[0]?.id ?? '')
  const [lender, setLender] = useState(wallets[1]?.id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const self = mode === 'self'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!self && !party.trim()) errs.party = 'Nama wajib diisi.'
    if (amount <= 0) errs.amount = 'Nominal harus lebih dari Rp 0.'
    if (!isValidDateInput(date)) errs.date = 'Tanggal tidak valid.'
    if (due && !isValidDateInput(due)) errs.due = 'Tanggal jatuh tempo tidak valid.'
    else if (due && due < date) errs.due = 'Jatuh tempo tidak boleh sebelum tanggal pinjam.'
    if (self) {
      if (!wallet) errs.wallet = 'Pilih dompet peminjam.'
      if (!lender) errs.lender = 'Pilih dompet pemberi.'
      else if (lender === wallet) errs.lender = 'Harus berbeda dari dompet peminjam.'
    }
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      const d = repository.addDebt({
        kind: self ? 'hutang' : mode, party, amount, date: dateInputToIso(date), note,
        ...(due ? { dueDate: due } : {}),
        ...(wallet ? { walletId: wallet } : {}),
        ...(self ? { counterWalletId: lender } : {}),
      })
      toast(self ? 'Pinjaman antar dompet dicatat.' : mode === 'hutang' ? 'Hutang dicatat.' : 'Piutang dicatat.')
      onDone(d.id)
    } catch (err) { setErrors({ amount: err instanceof Error ? err.message : 'Gagal menyimpan.' }) }
  }

  const walletOpts = (excl?: string) => wallets.map((w) => ({ value: w.id, label: `${w.name} · ${formatRupiah(walletBalance(w, s.transactions))}`, disabled: w.id === excl }))
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Segmented<Mode> label="Jenis catatan" value={mode} onChange={(m) => { setMode(m); setErrors({}) }}
        options={[{ value: 'hutang', label: 'Hutang saya' }, { value: 'piutang', label: 'Piutang' }, { value: 'self', label: 'Antar dompet' }]} />
      <p className="text-xs text-muted">
        {mode === 'hutang' && 'Kamu meminjam uang dari orang lain dan harus mengembalikannya.'}
        {mode === 'piutang' && 'Kamu meminjamkan uang ke orang lain dan akan menerimanya kembali.'}
        {self && 'Kamu meminjam dari dompetmu sendiri yang lain. Total saldo tidak berubah, hanya perlu dikembalikan nanti.'}
      </p>
      {!self && <Field label={mode === 'hutang' ? 'Pinjam dari siapa' : 'Dipinjam oleh siapa'} error={errors.party} htmlFor="d-party"><TextInput id="d-party" value={party} maxLength={40} placeholder="Nama orang" onChange={(e) => setParty(e.target.value)} /></Field>}
      <Field label="Nominal" error={errors.amount} htmlFor="d-amount"><AmountInput id="d-amount" value={amount} onChange={setAmount} invalid={!!errors.amount} /></Field>
      {self ? (
        <>
          <Field label="Pinjam dari dompet" error={errors.lender} htmlFor="d-lender"><PickerField id="d-lender" value={lender} onChange={setLender} placeholder="Pilih dompet pemberi" options={walletOpts(wallet)} invalid={!!errors.lender} /></Field>
          <Field label="Uang masuk ke dompet" error={errors.wallet} htmlFor="d-wallet"><PickerField id="d-wallet" value={wallet} onChange={setWallet} placeholder="Pilih dompet peminjam" options={walletOpts(lender)} invalid={!!errors.wallet} /></Field>
        </>
      ) : (
        <Field label={mode === 'hutang' ? 'Uang masuk ke dompet' : 'Uang keluar dari dompet'} htmlFor="d-wallet" hint="Pilih “Jangan ubah saldo” bila uangnya sudah lama terjadi dan tidak perlu mengubah saldo dompet sekarang.">
          <PickerField id="d-wallet" value={wallet} onChange={setWallet} placeholder="Pilih dompet" options={[{ value: '', label: 'Jangan ubah saldo dompet' }, ...walletOpts()]} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tanggal" error={errors.date} htmlFor="d-date"><TextInput id="d-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Jatuh tempo (opsional)" error={errors.due} htmlFor="d-due"><TextInput id="d-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </div>
      <Field label="Catatan (opsional)" htmlFor="d-note"><TextInput id="d-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>
      <Button type="submit" full>Simpan</Button>
    </form>
  )
}

function SummaryTile({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-2xl bg-peach/60 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`tabular mt-0.5 text-base font-bold ${tone}`}>{formatRupiah(value)}</p>
    </div>
  )
}

export function DebtsPage() {
  const s = useAppState()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.get('tambah') === '1')
  useEffect(() => { if (params.has('tambah')) setParams({}, { replace: true }) }, [params, setParams])
  const [filter, setFilter] = useState<Filter>('aktif')
  const today = todayInput()
  const totals = debtTotals(s)
  const all = s.debts.filter((d) => !d.voidedAt)
  const rows = all
    .map((d) => ({ d, status: debtStatus(d, s.transactions, today), rest: debtRemaining(d, s.transactions) }))
    .filter((r) => (filter === 'semua' ? true : filter === 'lunas' ? r.status === 'lunas' : r.status !== 'lunas'))
    .sort((a, b) => (a.d.dueDate ?? '9999').localeCompare(b.d.dueDate ?? '9999') || b.d.createdAt.localeCompare(a.d.createdAt))

  return (
    <div>
      <PageHeader title="Hutang Piutang" back="/lainnya" right={<Button size="sm" icon={<Plus size={16} />} onClick={() => setAdding(true)}>Tambah</Button>} />
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <SummaryTile label="Hutang saya" value={totals.hutang} tone="text-expense" />
          <SummaryTile label="Piutang (belum kembali)" value={totals.piutang} tone="text-income" />
        </div>
        {totals.antarDompet > 0 && <p className="mt-3 text-xs text-muted">Pinjaman antar dompetmu yang belum dikembalikan: <span className="tabular font-semibold text-ink">{formatRupiah(totals.antarDompet)}</span> (tidak mengubah total saldo).</p>}
      </Card>

      <div className="mt-4"><Segmented<Filter> label="Filter" value={filter} onChange={setFilter} options={[{ value: 'aktif', label: 'Belum lunas' }, { value: 'lunas', label: 'Lunas' }, { value: 'semua', label: 'Semua' }]} /></div>

      {all.length === 0 ? (
        <Card className="mt-4"><EmptyState icon={HandCoins} title="Belum ada catatan" text="Catat uang yang kamu pinjam, yang kamu pinjamkan, atau pinjaman antar dompetmu sendiri." action={<Button onClick={() => setAdding(true)}>Catat Sekarang</Button>} /></Card>
      ) : rows.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted">{filter === 'lunas' ? 'Belum ada yang lunas.' : 'Tidak ada yang belum lunas. 🎉'}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map(({ d, status, rest }) => {
            const self = isSelfDebt(d)
            const paid = debtPaid(d, s.transactions)
            const b = STATUS_BADGE[status]
            return (
              <Link key={d.id} to={`/lainnya/hutang/${d.id}`} className="press-card press block rounded-[20px] border border-line bg-surface p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor: self ? '#5B8DEF26' : d.kind === 'hutang' ? '#D6455D26' : '#4E9F6B26', color: self ? '#5B8DEF' : d.kind === 'hutang' ? '#D6455D' : '#4E9F6B' }}>
                    {self ? <ArrowLeftRight size={20} /> : <HandCoins size={22} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{debtTitle(s, d)}</p>
                    <p className="truncate text-xs text-muted">{debtCaption(d)}{d.dueDate ? ` · jatuh tempo ${formatDateShort(new Date(d.dueDate + 'T12:00:00'))}` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className={`tabular font-bold ${status === 'lunas' ? 'text-muted' : self ? 'text-ink' : d.kind === 'hutang' ? 'text-expense' : 'text-income'}`}>{formatRupiah(rest)}</p>
                    <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${b.cls}`}>{b.label}</span>
                  </div>
                </div>
                <div className="mt-3"><ProgressBar pct={(paid / d.amount) * 100} tone="goal" label={`Terbayar ${debtTitle(s, d)}`} /></div>
              </Link>
            )
          })}
        </div>
      )}
      <Overlay open={adding} onClose={() => setAdding(false)} title="Catat Hutang Piutang">{adding && <DebtForm onDone={(id) => { setAdding(false); navigate(`/lainnya/hutang/${id}`) }} />}</Overlay>
    </div>
  )
}

function PaymentForm({ debt, onDone }: { debt: Debt; onDone: () => void }) {
  const s = useAppState()
  const toast = useToast()
  const self = isSelfDebt(debt)
  const rest = debtRemaining(debt, s.transactions)
  const wallets = s.wallets.filter((w) => !w.archived)
  const [amount, setAmount] = useState(rest)
  const [wallet, setWallet] = useState(debt.walletId && wallets.some((w) => w.id === debt.walletId) ? debt.walletId : (wallets[0]?.id ?? ''))
  const [date, setDate] = useState(todayInput())
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (amount <= 0) errs.amount = 'Nominal harus lebih dari Rp 0.'
    else if (amount > rest) errs.amount = `Melebihi sisa (${formatRupiah(rest)}).`
    if (!self && !wallet) errs.wallet = 'Pilih dompet.'
    if (!isValidDateInput(date)) errs.date = 'Tanggal tidak valid.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      repository.addDebtPayment(debt.id, { amount, ...(self ? {} : { walletId: wallet }), date: dateInputToIso(date), note })
      toast(amount === rest ? 'Lunas! 🎉' : 'Pembayaran dicatat.')
      onDone()
    } catch (err) { setErrors({ amount: err instanceof Error ? err.message : 'Gagal menyimpan.' }) }
  }
  const verb = debt.kind === 'hutang' ? 'Bayar' : 'Terima'
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted">Sisa: <span className="tabular font-bold text-ink">{formatRupiah(rest)}</span></p>
      <Field label="Nominal" error={errors.amount} htmlFor="pay-amount"><AmountInput id="pay-amount" value={amount} onChange={setAmount} invalid={!!errors.amount} /></Field>
      <button type="button" onClick={() => setAmount(rest)} className="press -mt-2 text-sm font-semibold text-accent">Isi sebesar sisa (lunasi)</button>
      {self ? (
        <p className="rounded-2xl bg-peach/60 p-3 text-sm">Uang dikembalikan dari <b>{walletName(s, debt.walletId)}</b> ke <b>{walletName(s, debt.counterWalletId)}</b>.</p>
      ) : (
        <Field label={debt.kind === 'hutang' ? 'Bayar dari dompet' : 'Uang masuk ke dompet'} error={errors.wallet} htmlFor="pay-wallet">
          <PickerField id="pay-wallet" value={wallet} onChange={setWallet} placeholder="Pilih dompet" options={wallets.map((w) => ({ value: w.id, label: `${w.name} · ${formatRupiah(walletBalance(w, s.transactions))}` }))} invalid={!!errors.wallet} />
        </Field>
      )}
      <Field label="Tanggal" error={errors.date} htmlFor="pay-date"><TextInput id="pay-date" type="date" value={date} max={todayInput()} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Catatan (opsional)" htmlFor="pay-note"><TextInput id="pay-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>
      <Button type="submit" full>{self ? 'Catat Pengembalian' : `${verb} Sekarang`}</Button>
    </form>
  )
}

function EditForm({ debt, onDone }: { debt: Debt; onDone: () => void }) {
  const toast = useToast()
  const self = isSelfDebt(debt)
  const [party, setParty] = useState(debt.party)
  const [due, setDue] = useState(debt.dueDate ?? '')
  const [note, setNote] = useState(debt.note)
  const [error, setError] = useState('')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (due && !isValidDateInput(due)) return setError('Tanggal jatuh tempo tidak valid.')
    try { repository.updateDebt(debt.id, { ...(self ? {} : { party }), note, dueDate: due || null }); toast('Perubahan disimpan.'); onDone() }
    catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan.') }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {!self && <Field label="Nama" htmlFor="e-party"><TextInput id="e-party" value={party} maxLength={40} onChange={(e) => setParty(e.target.value)} /></Field>}
      <Field label="Jatuh tempo (opsional)" htmlFor="e-due"><TextInput id="e-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      <Field label="Catatan" htmlFor="e-note" error={error}><TextInput id="e-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>
      <p className="text-xs text-muted">Nominal tidak bisa diubah. Jika salah catat, hapus catatan ini lalu buat yang baru.</p>
      <Button type="submit" full>Simpan Perubahan</Button>
    </form>
  )
}

export function DebtDetailPage() {
  const { id } = useParams()
  const s = useAppState()
  const toast = useToast()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<'pay' | 'edit' | null>(null)
  const lastSheet = useRef<'pay' | 'edit'>('pay')
  if (sheet) lastSheet.current = sheet
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmPay, setConfirmPay] = useState<string | null>(null)
  const d = s.debts.find((x) => x.id === id && !x.voidedAt)
  if (!d) return <div><PageHeader title="Hutang Piutang" back="/lainnya/hutang" /><Card><EmptyState icon={HandCoins} title="Catatan tidak ditemukan" action={<Link to="/lainnya/hutang"><Button variant="soft">Kembali</Button></Link>} /></Card></div>

  const self = isSelfDebt(d)
  const paid = debtPaid(d, s.transactions)
  const rest = debtRemaining(d, s.transactions)
  const status = debtStatus(d, s.transactions, todayInput())
  const pays = debtPayments(d, s.transactions)
  const b = STATUS_BADGE[status]
  const rows: Array<[string, string]> = [
    ['Jenis', debtCaption(d)],
    ...(self ? ([['Dari dompet', walletName(s, d.counterWalletId)], ['Ke dompet', walletName(s, d.walletId)]] as Array<[string, string]>) : d.walletId ? ([['Dompet', walletName(s, d.walletId)]] as Array<[string, string]>) : []),
    ['Tanggal', formatDateShort(new Date(d.date))],
    ['Jatuh tempo', d.dueDate ? formatDateShort(new Date(d.dueDate + 'T12:00:00')) : '-'],
    ['Catatan', d.note || '-'],
  ]
  const payLabel = self ? 'Catat Pengembalian' : d.kind === 'hutang' ? 'Bayar / Cicil' : 'Terima Pembayaran'

  const doDelete = () => {
    try {
      repository.voidDebt(d.id)
      setConfirmDelete(false)
      toast('Catatan dihapus, saldo dompet dikembalikan.', {
        actionLabel: 'Urungkan',
        onAction: () => { try { repository.restoreDebt(d.id); toast('Catatan dipulihkan.') } catch (e) { toast(e instanceof Error ? e.message : 'Gagal memulihkan.', { kind: 'error' }) } },
      })
      navigate('/lainnya/hutang', { replace: true })
    } catch (e) { toast(e instanceof Error ? e.message : 'Gagal menghapus.', { kind: 'error' }) }
  }
  const doVoidPay = () => {
    const txId = confirmPay
    setConfirmPay(null)
    if (!txId) return
    try { repository.voidDebtPayment(d.id, txId); toast('Pembayaran dibatalkan, saldo disesuaikan.') }
    catch (e) { toast(e instanceof Error ? e.message : 'Gagal membatalkan.', { kind: 'error' }) }
  }

  return (
    <div>
      <PageHeader title={debtTitle(s, d)} back="/lainnya/hutang" right={<Button variant="soft" size="sm" icon={<Pencil size={16} />} onClick={() => setSheet('edit')}>Ubah</Button>} />
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Sisa</p>
            <p className="tabular text-3xl font-bold" data-testid="debt-rest">{formatRupiah(rest)}</p>
            <p className="text-sm text-muted">dari {formatRupiah(d.amount)}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${b.cls}`}>{b.label}</span>
        </div>
        <div className="mt-4"><ProgressBar pct={(paid / d.amount) * 100} tone="goal" label="Kemajuan pelunasan" /></div>
        <p className="tabular mt-2 text-sm text-muted">Terbayar {formatRupiah(paid)}</p>
        {rest > 0 && <Button full className="mt-4" icon={<Plus size={18} />} onClick={() => setSheet('pay')}>{payLabel}</Button>}
      </Card>

      <dl className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
            <dt className="shrink-0 text-muted">{k}</dt>
            <dd className="min-w-0 break-words text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <Card className="mt-4">
        <SectionHeader title="Riwayat Pembayaran" subtitle={`${pays.length} pembayaran`} />
        {pays.length === 0 ? <p className="py-4 text-center text-sm text-muted">Belum ada pembayaran.</p> : (
          <ul className="divide-y divide-line">
            {pays.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{formatDateShort(new Date(t.date))}</p>
                  <p className="truncate text-xs text-muted">{self ? `${walletName(s, t.walletId)} → ${walletName(s, t.toWalletId)}` : walletName(s, t.walletId)}{t.note ? ` · ${t.note}` : ''}</p>
                </div>
                <p className="tabular font-bold">{formatRupiah(t.amount)}</p>
                <button type="button" aria-label="Batalkan pembayaran ini" onClick={() => setConfirmPay(t.id)} className="press grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-peach"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Button variant="outline" full className="mt-6 !text-expense" icon={<Trash2 size={18} />} onClick={() => setConfirmDelete(true)}>Hapus Catatan</Button>
      <Overlay open={!!sheet} onClose={() => setSheet(null)} title={lastSheet.current === 'edit' ? 'Ubah Catatan' : payLabel}>
        {sheet === 'edit' && <EditForm debt={d} onDone={() => setSheet(null)} />}
        {sheet === 'pay' && <PaymentForm debt={d} onDone={() => setSheet(null)} />}
      </Overlay>
      <ConfirmDialog open={confirmDelete} title="Hapus catatan?" text="Catatan beserta semua pergerakan uangnya (pokok dan cicilan) dibatalkan, dan saldo dompet kembali seperti sebelum dicatat. Kamu bisa mengurungkannya sesaat setelah dihapus." confirmLabel="Hapus" onConfirm={doDelete} onCancel={() => setConfirmDelete(false)} />
      <ConfirmDialog open={!!confirmPay} title="Batalkan pembayaran?" text="Pembayaran ini dibatalkan dan saldo dompet disesuaikan. Sisa hutang bertambah lagi." confirmLabel="Batalkan" onConfirm={doVoidPay} onCancel={() => setConfirmPay(null)} />
    </div>
  )
}
