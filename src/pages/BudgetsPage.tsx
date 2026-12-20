import { useRef, useState } from 'react'
import { PiggyBank, Plus, Trash2 } from 'lucide-react'
import { useAppState, useNow } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { budgetOverview, budgetUsage } from '../lib/finance'
import { formatRupiah } from '../lib/format'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Overlay } from '../components/ui/Overlay'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/States'
import { AmountInput, Field, PickerField, Segmented } from '../components/ui/Controls'
import { CategoryBadge } from '../components/ui/CategoryBadge'
import { ProgressBar, STATUS_LABEL, STATUS_TEXT } from '../components/ui/Progress'
import type { BudgetPeriod } from '../types'

function BudgetForm({ id, onDone }: { id?: string; onDone: () => void }) {
  const s = useAppState()
  const toast = useToast()
  const b = s.budgets.find((x) => x.id === id)
  const [categoryId, setCategoryId] = useState(b?.categoryId ?? '')
  const [limit, setLimit] = useState(b?.limit ?? 0)
  const [period, setPeriod] = useState<BudgetPeriod>(b?.period ?? 'monthly')
  const [errors, setErrors] = useState<{ category?: string; limit?: string }>({})
  const [confirmDelete, setConfirmDelete] = useState(false)

  const taken = new Set(s.budgets.filter((x) => x.period === period && x.id !== id).map((x) => x.categoryId))
  const options = s.categories.filter((c) => c.type === 'expense' && (!c.archived || c.id === b?.categoryId)).map((c) => ({ value: c.id, label: taken.has(c.id) ? `${c.name} (sudah ada)` : c.name, disabled: taken.has(c.id) }))
  const cat = s.categories.find((c) => c.id === categoryId)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    if (!categoryId) errs.category = 'Pilih kategori pengeluaran.'
    if (limit <= 0) errs.limit = 'Batas anggaran harus lebih dari Rp 0.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    try { repository.upsertBudget({ id, categoryId, limit, period }); toast(b ? 'Anggaran diperbarui.' : 'Anggaran ditambahkan.'); onDone() }
    catch (err) { setErrors({ category: err instanceof Error ? err.message : 'Gagal menyimpan.' }) }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Periode"><Segmented<BudgetPeriod> label="Periode anggaran" value={period} onChange={(p) => { setPeriod(p); if (taken.has(categoryId)) setCategoryId('') }} options={[{ value: 'monthly', label: 'Bulanan' }, { value: 'weekly', label: 'Mingguan' }]} /></Field>
      <Field label="Kategori" error={errors.category} htmlFor="b-cat">
        <PickerField id="b-cat" value={categoryId} onChange={setCategoryId} placeholder="Pilih kategori" invalid={!!errors.category} options={options}
          leading={cat ? <CategoryBadge icon={cat.icon} color={cat.color} size="sm" /> : undefined} />
      </Field>
      <Field label="Batas pengeluaran" error={errors.limit} htmlFor="b-limit"><AmountInput id="b-limit" value={limit} onChange={setLimit} invalid={!!errors.limit} /></Field>
      <Button type="submit" full>{b ? 'Simpan Perubahan' : 'Simpan Anggaran'}</Button>
      {b && <Button type="button" variant="outline" full className="!text-expense" icon={<Trash2 size={18} />} onClick={() => setConfirmDelete(true)}>Hapus Anggaran</Button>}
      <ConfirmDialog open={confirmDelete} title="Hapus anggaran?" text="Batas anggaran ini dihapus. Transaksi yang sudah tercatat tidak berubah." confirmLabel="Hapus"
        onConfirm={() => { repository.deleteBudget(b!.id); toast('Anggaran dihapus.'); onDone() }} onCancel={() => setConfirmDelete(false)} />
    </form>
  )
}

export default function BudgetsPage() {
  const s = useAppState()
  const now = useNow()
  const [sheet, setSheet] = useState<{ id?: string } | null>(null)
  const last = useRef(sheet)
  if (sheet) last.current = sheet
  const overview = budgetOverview(s.budgets, s.transactions, now)
  const rows = s.budgets.map((b) => ({ b, u: budgetUsage(b, s.transactions, now), c: s.categories.find((x) => x.id === b.categoryId) })).filter((r) => r.c).sort((a, b) => b.u.pct - a.u.pct)
  return (
    <div>
      <PageHeader title="Anggaran" back="/lainnya" right={<Button size="sm" icon={<Plus size={16} />} onClick={() => setSheet({})}>Tambah</Button>} />
      {overview.limit > 0 && (
        <Card className="mb-4">
          <p className="text-sm text-muted">Sisa anggaran bulan ini</p>
          <p className={`tabular text-2xl font-bold ${overview.remaining < 0 ? 'text-expense' : ''}`}>{formatRupiah(overview.remaining)}</p>
          <p className="text-xs text-muted">terpakai {formatRupiah(overview.spent)} dari {formatRupiah(overview.limit)} (anggaran bulanan)</p>
        </Card>
      )}
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-yellow" />Aman (&lt; 75%)</span>
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-orange" />Hampir habis (75–99%)</span>
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-expense" />Terlampaui (≥ 100%)</span>
      </div>
      {rows.length === 0 ? (
        <Card><EmptyState icon={PiggyBank} title="Belum ada anggaran" text="Tetapkan batas pengeluaran per kategori. Kamu akan diberi peringatan saat hampir habis." action={<Button onClick={() => setSheet({})}>Buat Anggaran</Button>} /></Card>
      ) : (
        <div className="space-y-3">
          {rows.map(({ b, u, c }) => (
            <button key={b.id} onClick={() => setSheet({ id: b.id })} className="press-card press block w-full rounded-[20px] border border-line bg-surface p-4 text-left shadow-soft">
              <div className="flex items-center gap-3">
                <CategoryBadge icon={c!.icon} color={c!.color} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c!.name}</p>
                  <p className="text-xs text-muted">{b.period === 'weekly' ? 'Mingguan' : 'Bulanan'} · batas {formatRupiah(b.limit)}</p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${STATUS_TEXT[u.status]}`}>{Math.round(u.pct)}%</p>
                  <p className={`text-[11px] ${STATUS_TEXT[u.status]}`}>{STATUS_LABEL[u.status]}</p>
                </div>
              </div>
              <div className="mt-3"><ProgressBar pct={u.pct} tone={u.status} label={`Penggunaan anggaran ${c!.name}`} /></div>
              <p className="tabular mt-2 text-xs text-muted">Terpakai {formatRupiah(u.spent)} · {u.remaining >= 0 ? `sisa ${formatRupiah(u.remaining)}` : `lebih ${formatRupiah(-u.remaining)}`}</p>
            </button>
          ))}
        </div>
      )}
      <Overlay open={!!sheet} onClose={() => setSheet(null)} title={last.current?.id ? 'Ubah Anggaran' : 'Tambah Anggaran'}>
        {last.current && <BudgetForm key={last.current.id ?? 'new'} id={last.current.id} onDone={() => setSheet(null)} />}
      </Overlay>
    </div>
  )
}
