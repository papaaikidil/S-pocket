import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useAppState, useNow } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { goalContributions, goalProgress, walletBalance } from '../lib/finance'
import { dateInputToIso, formatDateShort, isValidDateInput, toDateInput } from '../lib/dates'
import { formatRupiah } from '../lib/format'
import { ICONS } from '../lib/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, SectionHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Overlay } from '../components/ui/Overlay'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/States'
import { AmountInput, Field, PickerField, Segmented, TextInput } from '../components/ui/Controls'
import { ProgressBar } from '../components/ui/Progress'
import type { IconKey } from '../types'

const GOAL_ICONS: IconKey[] = ['piggy', 'plane', 'home', 'car', 'school', 'heart', 'gift', 'baby', 'bike', 'shirt', 'phone', 'wallet']

function GoalForm({ id, onDone }: { id?: string; onDone: () => void }) {
  const s = useAppState()
  const toast = useToast()
  const g = s.goals.find((x) => x.id === id)
  const [name, setName] = useState(g?.name ?? '')
  const [target, setTarget] = useState(g?.target ?? 0)
  const [date, setDate] = useState(g?.targetDate ?? toDateInput(new Date(new Date().getFullYear() + 1, new Date().getMonth(), new Date().getDate())))
  const [icon, setIcon] = useState<IconKey>(g?.icon ?? 'piggy')
  const [errors, setErrors] = useState<{ name?: string; target?: string; date?: string }>({})

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    if (!name.trim()) errs.name = 'Nama target wajib diisi.'
    if (target <= 0) errs.target = 'Nominal target harus lebih dari Rp 0.'
    if (!isValidDateInput(date)) errs.date = 'Tanggal target tidak valid.'
    else if (!g && date <= toDateInput(new Date())) errs.date = 'Tanggal target harus setelah hari ini.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      if (g) repository.updateGoal(g.id, { name, target, targetDate: date, icon })
      else repository.addGoal({ name, target, targetDate: date, icon })
      toast(g ? 'Target diperbarui.' : 'Target tabungan dibuat.')
      onDone()
    } catch (err) { setErrors({ name: err instanceof Error ? err.message : 'Gagal menyimpan.' }) }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Nama target" error={errors.name} htmlFor="g-name"><TextInput id="g-name" value={name} maxLength={40} placeholder="Mis. Liburan Keluarga" onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Nominal target" error={errors.target} htmlFor="g-target"><AmountInput id="g-target" value={target} onChange={setTarget} invalid={!!errors.target} /></Field>
      <Field label="Tanggal target" error={errors.date} htmlFor="g-date"><TextInput id="g-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Ikon</legend>
        <div className="grid grid-cols-6 gap-2">
          {GOAL_ICONS.map((k) => { const I = ICONS[k]; return (
            <button key={k} type="button" aria-label={`Ikon ${k}`} aria-pressed={icon === k} onClick={() => setIcon(k)} className={`press grid aspect-square place-items-center rounded-xl border ${icon === k ? 'border-primary-soft bg-peach text-accent' : 'border-line text-muted'}`}><I size={20} /></button>
          ) })}
        </div>
      </fieldset>
      <Button type="submit" full>{g ? 'Simpan Perubahan' : 'Buat Target'}</Button>
    </form>
  )
}

function ContributionForm({ goalId, onDone }: { goalId: string; onDone: () => void }) {
  const s = useAppState()
  const toast = useToast()
  const wallets = s.wallets.filter((w) => !w.archived)
  const [mode, setMode] = useState<'wallet' | 'manual'>('wallet')
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState(0)
  const [from, setFrom] = useState(wallets[0]?.id ?? '')
  const [to, setTo] = useState('')
  const [date, setDate] = useState(toDateInput(new Date()))
  const [errors, setErrors] = useState<{ amount?: string; from?: string; to?: string; date?: string }>({})

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    if (amount <= 0) errs.amount = 'Nominal harus lebih dari Rp 0.'
    if (mode === 'wallet') {
      if (!from) errs.from = 'Pilih dompet asal.'
      if (to && to === from) errs.to = 'Dompet tujuan harus berbeda dari dompet asal.'
    }
    if (!isValidDateInput(date)) errs.date = 'Tanggal tidak valid.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try {
      if (mode === 'manual') repository.addManualSaving(goalId, { amount, date: dateInputToIso(date), note })
      else repository.addContribution(goalId, { amount, walletId: from, ...(to ? { toWalletId: to } : {}), date: dateInputToIso(date) })
      toast('Kontribusi tabungan dicatat.'); onDone()
    }
    catch (err) { toast(err instanceof Error ? err.message : 'Gagal menyimpan.', { kind: 'error' }) }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Segmented value={mode} onChange={setMode} label="Sumber kontribusi" options={[{ value: 'wallet', label: 'Dari dompet' }, { value: 'manual', label: 'Manual' }]} />
      <Field label="Nominal" error={errors.amount} htmlFor="k-amount"><AmountInput id="k-amount" value={amount} onChange={setAmount} invalid={!!errors.amount} /></Field>
      {mode === 'wallet' && <>
      <Field label="Ambil dari dompet" error={errors.from} htmlFor="k-from"><PickerField id="k-from" value={from} onChange={setFrom} placeholder="Pilih dompet" options={wallets.map((w) => ({ value: w.id, label: `${w.name} · ${formatRupiah(walletBalance(w, s.transactions))}`, disabled: w.id === to }))} /></Field>
      <Field label="Simpan ke dompet (opsional)" error={errors.to} htmlFor="k-to">
        <PickerField id="k-to" value={to} onChange={setTo} placeholder="Tidak dipindah ke dompet lain" options={[{ value: '', label: 'Tidak dipindah ke dompet lain' }, ...wallets.map((w) => ({ value: w.id, label: w.name, disabled: w.id === from }))]} />
      </Field>
      </>}
      <Field label="Tanggal" error={errors.date} htmlFor="k-date"><TextInput id="k-date" type="date" value={date} max={toDateInput(new Date())} onChange={(e) => setDate(e.target.value)} /></Field>
      {mode === 'manual' && <Field label="Catatan (opsional)" htmlFor="k-note"><TextInput id="k-note" value={note} maxLength={120} placeholder="Mis. Uang celengan" onChange={(e) => setNote(e.target.value)} /></Field>}
      <p className="text-xs text-muted">
        {mode === 'wallet'
          ? to
            ? 'Dicatat sebagai transfer antar-dompet, jadi saldo total tidak berubah dan tidak dihitung sebagai pengeluaran.'
            : 'Uang keluar dari dompet asal dan langsung tercatat di target. Tidak dihitung sebagai pengeluaran, tapi saldo dompet dan total berkurang.'
          : 'Dicatat langsung ke target, tanpa mengambil dari dompet mana pun. Saldo dompet tidak berubah.'}
      </p>
      <Button type="submit" full>Simpan Kontribusi</Button>
    </form>
  )
}

export function GoalsPage() {
  const s = useAppState()
  const now = useNow()
  const [adding, setAdding] = useState(false)
  return (
    <div>
      <PageHeader title="Target Tabungan" back="/lainnya" right={<Button size="sm" icon={<Plus size={16} />} onClick={() => setAdding(true)}>Tambah</Button>} />
      {s.goals.length === 0 ? (
        <Card><EmptyState icon={Target} title="Belum ada target" text="Buat target tabungan, tentukan nominal dan tanggalnya, lalu cicil sedikit demi sedikit." action={<Button onClick={() => setAdding(true)}>Buat Target</Button>} /></Card>
      ) : (
        <div className="space-y-3">
          {s.goals.map((g) => {
            const p = goalProgress(g, s.transactions, now)
            const I = ICONS[g.icon]
            return (
              <Link key={g.id} to={`/lainnya/target/${g.id}`} className="press-card press block rounded-[20px] border border-line bg-surface p-4 shadow-soft">
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-peach text-accent"><I size={24} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{g.name}</p>
                    <p className="text-xs text-muted">Target {formatDateShort(new Date(g.targetDate + 'T12:00:00'))}</p>
                  </div>
                  <p className="text-lg font-bold text-accent">{Math.round(p.pct)}%</p>
                </div>
                <div className="mt-3"><ProgressBar pct={p.pct} tone="goal" label={`Kemajuan target ${g.name}`} /></div>
                <p className="tabular mt-2 text-sm text-muted">{formatRupiah(p.saved)} <span className="text-xs">dari {formatRupiah(g.target)}</span></p>
              </Link>
            )
          })}
        </div>
      )}
      <Overlay open={adding} onClose={() => setAdding(false)} title="Buat Target Tabungan">{adding && <GoalForm onDone={() => setAdding(false)} />}</Overlay>
    </div>
  )
}

export function GoalDetailPage() {
  const { id } = useParams()
  const s = useAppState()
  const now = useNow()
  const toast = useToast()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<'edit' | 'add' | null>(null)
  const lastSheet = useRef<'edit' | 'add'>('add')
  if (sheet) lastSheet.current = sheet
  const [confirmDelete, setConfirmDelete] = useState(false)
  const g = s.goals.find((x) => x.id === id)
  if (!g) return <div><PageHeader title="Target" back="/lainnya/target" /><Card><EmptyState icon={Target} title="Target tidak ditemukan" action={<Link to="/lainnya/target"><Button variant="soft">Kembali</Button></Link>} /></Card></div>

  const p = goalProgress(g, s.transactions, now)
  const entries = [
    ...goalContributions(g, s.transactions).map((t) => ({ key: t.id, date: t.date, amount: t.amount, label: `${s.wallets.find((w) => w.id === t.walletId)?.name ?? ''} → ${t.toWalletId ? (s.wallets.find((w) => w.id === t.toWalletId)?.name ?? '') : 'target'}`, manualId: '', txId: t.toWalletId ? '' : t.id })),
    ...(g.manual ?? []).map((m) => ({ key: m.id, date: m.date, amount: m.amount, label: m.note ? `Manual · ${m.note}` : 'Manual', manualId: m.id, txId: '' })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  const I = ICONS[g.icon]
  return (
    <div>
      <PageHeader title={g.name} back="/lainnya/target" right={<Button variant="soft" size="sm" icon={<Pencil size={16} />} onClick={() => setSheet('edit')}>Ubah</Button>} />
      <Card>
        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-peach text-accent"><I size={28} /></span>
          <div className="min-w-0 flex-1">
            <p className="tabular text-2xl font-bold">{formatRupiah(p.saved)}</p>
            <p className="text-sm text-muted">dari {formatRupiah(g.target)}</p>
          </div>
          <p className="text-2xl font-bold text-accent">{Math.round(p.pct)}%</p>
        </div>
        <div className="mt-4"><ProgressBar pct={p.pct} tone="goal" label={`Kemajuan target ${g.name}`} /></div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-peach/60 p-3"><dt className="text-xs text-muted">Kurang</dt><dd className="tabular font-bold">{formatRupiah(p.remaining)}</dd></div>
          <div className="rounded-2xl bg-peach/60 p-3"><dt className="text-xs text-muted">Sisa waktu</dt><dd className="font-bold">{p.done ? 'Tercapai 🎉' : p.daysLeft > 0 ? `${p.daysLeft} hari` : 'Lewat tanggal'}</dd></div>
        </dl>
        {p.perMonth !== null && <p className="mt-3 text-sm text-muted">Supaya tepat waktu, sisihkan sekitar <span className="font-semibold text-ink">{formatRupiah(p.perMonth)}</span> per bulan.</p>}
        <Button full className="mt-4" icon={<Plus size={18} />} onClick={() => setSheet('add')}>Tambah Kontribusi</Button>
      </Card>

      <Card className="mt-4">
        <SectionHeader title="Riwayat Kontribusi" subtitle={`${entries.length} kontribusi`} />
        {entries.length === 0 ? <p className="py-4 text-center text-sm text-muted">Belum ada kontribusi.</p> : (
          <ul className="divide-y divide-line">
            {entries.map((t) => (
              <li key={t.key} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{formatDateShort(new Date(t.date))}</p>
                  <p className="truncate text-xs text-muted">{t.label}</p>
                </div>
                <p className="tabular font-bold text-income">+{formatRupiah(t.amount)}</p>
                {t.txId && (
                  <button type="button" aria-label="Batalkan kontribusi" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-peach"
                    onClick={() => {
                      const id = t.txId
                      repository.voidTransaction(id)
                      toast('Kontribusi dibatalkan, uang kembali ke dompet.', { actionLabel: 'Urungkan', onAction: () => { try { repository.restoreTransaction(id) } catch { /* sudah berubah */ } } })
                    }}>
                    <Trash2 size={16} />
                  </button>
                )}
                {t.manualId && (
                  <button type="button" aria-label="Hapus catatan manual" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-peach"
                    onClick={() => { repository.removeManualSaving(g.id, t.manualId); toast('Catatan manual dihapus.') }}>
                    <Trash2 size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Button variant="outline" full className="mt-6 !text-expense" icon={<Trash2 size={18} />} onClick={() => setConfirmDelete(true)}>Hapus Target</Button>
      <Overlay open={!!sheet} onClose={() => setSheet(null)} title={lastSheet.current === 'edit' ? 'Ubah Target' : 'Tambah Kontribusi'}>
        {sheet === 'edit' && <GoalForm id={g.id} onDone={() => setSheet(null)} />}
        {sheet === 'add' && <ContributionForm goalId={g.id} onDone={() => setSheet(null)} />}
      </Overlay>
      <ConfirmDialog open={confirmDelete} title="Hapus target?" text="Target dihapus. Kontribusi yang berupa transfer ke dompet tetap ada sebagai transfer biasa. Kontribusi yang diambil dari dompet tanpa dompet tujuan dibatalkan, jadi uangnya kembali ke dompet asal." confirmLabel="Hapus"
        onConfirm={() => { repository.deleteGoal(g.id); toast('Target dihapus.'); navigate('/lainnya/target', { replace: true }) }} onCancel={() => setConfirmDelete(false)} />
    </div>
  )
}
