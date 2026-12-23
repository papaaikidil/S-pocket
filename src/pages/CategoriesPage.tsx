import { useState } from 'react'
import { Archive, ArchiveRestore, Plus, Tags, Trash2 } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { CATEGORY_COLORS, ICONS, ICON_KEYS } from '../lib/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ListRow } from '../components/ui/ListRow'
import { Overlay } from '../components/ui/Overlay'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/States'
import { Field, Segmented, TextInput } from '../components/ui/Controls'
import { CategoryBadge } from '../components/ui/CategoryBadge'
import type { CategoryType, IconKey } from '../types'

function CategoryForm({ id, type, onDone }: { id?: string; type: CategoryType; onDone: () => void }) {
  const s = useAppState()
  const toast = useToast()
  const c = s.categories.find((x) => x.id === id)
  const [name, setName] = useState(c?.name ?? '')
  const [icon, setIcon] = useState<IconKey>(c?.icon ?? 'tag')
  const [color, setColor] = useState(c?.color ?? CATEGORY_COLORS[0]!)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [moveTo, setMoveTo] = useState('')
  const txCount = c ? s.transactions.filter((t) => t.categoryId === c.id).length : 0
  const budgetCount = c ? s.budgets.filter((b) => b.categoryId === c.id).length : 0
  const targets = c ? s.categories.filter((x) => x.type === c.type && x.id !== c.id && !x.archived) : []
  const used = c ? s.transactions.filter((t) => t.categoryId === c.id).length + s.budgets.filter((b) => b.categoryId === c.id).length : 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Nama kategori wajib diisi.')
    try {
      if (c) repository.updateCategory(c.id, { name, icon, color })
      else repository.addCategory({ name, type, icon, color })
      toast(c ? 'Kategori diperbarui.' : 'Kategori ditambahkan.')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kategori.')
    }
  }
  const remove = () => {
    try { repository.deleteCategory(c!.id, txCount > 0 ? { moveTo } : undefined); toast('Kategori dihapus.'); onDone() }
    catch (e) { setConfirmDelete(false); toast(e instanceof Error ? e.message : 'Gagal menghapus.', { kind: 'error' }) }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex justify-center"><CategoryBadge icon={icon} color={color} size="lg" /></div>
      <Field label="Nama kategori" error={error} htmlFor="c-name"><TextInput id="c-name" value={name} maxLength={40} placeholder="Mis. Zakat & Sedekah" onChange={(e) => { setName(e.target.value); setError('') }} /></Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Ikon</legend>
        <div className="grid grid-cols-6 gap-2">
          {ICON_KEYS.map((k) => {
            const I = ICONS[k]
            return (
              <button key={k} type="button" aria-label={`Ikon ${k}`} aria-pressed={icon === k} onClick={() => setIcon(k)}
                className={`press grid aspect-square place-items-center rounded-xl border ${icon === k ? 'border-primary-soft bg-peach text-accent' : 'border-line text-muted'}`}><I size={20} /></button>
            )
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Warna</legend>
        <div className="flex flex-wrap gap-3">
          {CATEGORY_COLORS.map((col) => (
            <button key={col} type="button" aria-label={`Warna ${col}`} aria-pressed={color === col} onClick={() => setColor(col)}
              className={`press h-9 w-9 rounded-full ring-offset-2 ring-offset-[var(--card)] ${color === col ? 'ring-2 ring-[var(--ink)]' : ''}`} style={{ backgroundColor: col }} />
          ))}
        </div>
      </fieldset>
      <Button type="submit" full>{c ? 'Simpan Perubahan' : 'Tambah Kategori'}</Button>
      {c && (
        <div className="grid gap-3 border-t border-line pt-4">
          {used > 0 && (
            <>
              <Button type="button" variant="outline" icon={c.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />} onClick={() => { repository.setCategoryArchived(c.id, !c.archived); toast(c.archived ? 'Kategori diaktifkan kembali.' : 'Kategori diarsipkan.'); onDone() }}>
                {c.archived ? 'Aktifkan Kembali' : 'Arsipkan Kategori'}
              </Button>
              <p className="text-xs text-muted">Dipakai {txCount} transaksi{budgetCount ? ` dan ${budgetCount} anggaran` : ''}. Arsipkan untuk menyembunyikan tanpa mengubah riwayat, atau hapus dengan memindahkan transaksinya ke kategori lain.</p>
            </>
          )}
          {txCount > 0 && (
            <Field label="Pindahkan transaksi ke" htmlFor="c-move">
              <select id="c-move" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="min-h-12 w-full rounded-2xl border border-line bg-surface px-4">
                <option value="">Pilih kategori…</option>
                {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
          )}
          <Button type="button" variant="outline" className="!text-expense" icon={<Trash2 size={18} />} disabled={txCount > 0 && !moveTo} onClick={() => setConfirmDelete(true)}>Hapus Kategori</Button>
        </div>
      )}
      <ConfirmDialog open={confirmDelete} title="Hapus kategori?" text={txCount > 0 ? `Kategori ini dihapus dan ${txCount} transaksinya dipindahkan ke "${targets.find((x) => x.id === moveTo)?.name ?? ''}"${budgetCount ? `. ${budgetCount} anggaran kategori ini ikut dihapus` : ''}.` : budgetCount ? `Kategori dan ${budgetCount} anggarannya akan dihapus.` : 'Kategori ini belum dipakai dan akan dihapus.'} confirmLabel="Hapus" onConfirm={remove} onCancel={() => setConfirmDelete(false)} />
    </form>
  )
}

export default function CategoriesPage() {
  const s = useAppState()
  const [type, setType] = useState<CategoryType>('expense')
  const [sheet, setSheet] = useState<{ id?: string } | null>(null)
  const list = s.categories.filter((c) => c.type === type)
  const count = (id: string) => s.transactions.filter((t) => !t.voidedAt && t.categoryId === id).length
  return (
    <div>
      <PageHeader title="Kategori" back="/lainnya" right={<Button size="sm" icon={<Plus size={16} />} onClick={() => setSheet({})}>Tambah</Button>} />
      <Segmented<CategoryType> label="Jenis kategori" value={type} onChange={setType} options={[{ value: 'expense', label: 'Pengeluaran' }, { value: 'income', label: 'Pemasukan' }]} />
      <div className="mt-4">
        {list.length === 0 ? (
          <Card><EmptyState icon={Tags} title="Belum ada kategori" action={<Button onClick={() => setSheet({})}>Tambah Kategori</Button>} /></Card>
        ) : (
          <Card className="!p-2">
            {list.map((c) => (
              <ListRow key={c.id} onClick={() => setSheet({ id: c.id })} leading={<CategoryBadge icon={c.icon} color={c.color} />} title={c.name}
                subtitle={`${count(c.id)} transaksi${c.archived ? ' · diarsipkan' : ''}`} />
            ))}
          </Card>
        )}
      </div>
      <Overlay open={!!sheet} onClose={() => setSheet(null)} title={sheet?.id ? 'Ubah Kategori' : 'Tambah Kategori'}>
        {sheet && <CategoryForm key={sheet.id ?? 'new'} id={sheet.id} type={type} onDone={() => setSheet(null)} />}
      </Overlay>
    </div>
  )
}
