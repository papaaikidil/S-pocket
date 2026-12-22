import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Wallet as WalletIcon } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { repository } from '../services/repository'
import { useToast } from '../context/ToastContext'
import { walletBalance, totalBalance } from '../lib/finance'
import { WALLET_KINDS, walletKind } from '../lib/walletKinds'
import { formatRupiah } from '../lib/format'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ListRow } from '../components/ui/ListRow'
import { Overlay } from '../components/ui/Overlay'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/States'
import { AmountInput, Field, PickerField, TextInput, Toggle } from '../components/ui/Controls'
import { Money } from '../components/ui/Money'
import { TransactionItem } from '../components/features/TransactionItem'
import type { WalletKind } from '../types'

function WalletForm({ id, onDone }: { id?: string; onDone: () => void }) {
  const s = useAppState()
  const toast = useToast()
  const w = s.wallets.find((x) => x.id === id)
  const [name, setName] = useState(w?.name ?? '')
  const [kind, setKind] = useState<WalletKind>(w?.kind ?? 'bank')
  const [opening, setOpening] = useState(w?.openingBalance ?? 0)
  const [excluded, setExcluded] = useState(!!w?.excludeFromTotal)
  const [error, setError] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Nama dompet wajib diisi.')
    try {
      if (w) repository.updateWallet(w.id, { name, kind, openingBalance: opening, excludeFromTotal: excluded })
      else repository.addWallet({ name, kind, openingBalance: opening, excludeFromTotal: excluded })
      toast(w ? 'Dompet diperbarui.' : 'Dompet ditambahkan.')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan dompet.')
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Nama dompet" error={error} htmlFor="w-name"><TextInput id="w-name" value={name} maxLength={40} placeholder="Mis. Rekening BCA" onChange={(e) => { setName(e.target.value); setError('') }} /></Field>
      <Field label="Jenis" htmlFor="w-kind">
        <PickerField id="w-kind" value={kind} onChange={(v) => setKind(v as WalletKind)} placeholder="Pilih jenis" options={WALLET_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
      </Field>
      <Field label="Saldo awal" htmlFor="w-open" hint="Saldo sebelum transaksi pertama yang kamu catat di S-pocket.">
        <AmountInput id="w-open" value={opening} onChange={setOpening} />
      </Field>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-field p-3">
        <div className="text-sm">
          <p className="font-semibold">Kecualikan dari total</p>
          <p className="mt-0.5 text-muted">Saldo, pemasukan, dan pengeluaran dompet ini tidak dihitung di Beranda, Laporan, dan total Dompet.</p>
        </div>
        <Toggle checked={excluded} onChange={setExcluded} label="Kecualikan dari total" />
      </div>
      <Button type="submit" full>{w ? 'Simpan Perubahan' : 'Tambah Dompet'}</Button>
    </form>
  )
}

export function WalletsPage() {
  const s = useAppState()
  const [adding, setAdding] = useState(false)
  const active = s.wallets.filter((w) => !w.archived)
  const archived = s.wallets.filter((w) => w.archived)
  return (
    <div>
      <PageHeader title="Dompet" back="/lainnya" right={<Button size="sm" icon={<Plus size={16} />} onClick={() => setAdding(true)}>Tambah</Button>} />
      <Card className="mb-4 !p-4">
        <p className="text-sm text-muted">{s.wallets.some((w) => w.excludeFromTotal && !w.archived) ? 'Total saldo (tanpa dompet yang dikecualikan)' : 'Total saldo semua dompet'}</p>
        <Money value={totalBalance(s)} maskable className="block text-2xl font-bold" />
      </Card>
      {active.length === 0 ? (
        <Card><EmptyState icon={WalletIcon} title="Belum ada dompet" text="Buat dompet untuk uang tunai, rekening, atau e-wallet." action={<Button onClick={() => setAdding(true)}>Tambah Dompet</Button>} /></Card>
      ) : (
        <Card className="!p-2">
          {active.map((w) => {
            const k = walletKind(w.kind)
            return <ListRow key={w.id} to={`/lainnya/dompet/${w.id}`} icon={k.icon} tint={k.color} title={w.name} subtitle={w.excludeFromTotal ? `${k.label} · Di luar total` : k.label} trailing={<Money value={walletBalance(w, s.transactions)} maskable className="font-bold" />} />
          })}
        </Card>
      )}
      {archived.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold text-muted">Diarsipkan</h2>
          <Card className="!p-2 opacity-80">
            {archived.map((w) => <ListRow key={w.id} to={`/lainnya/dompet/${w.id}`} icon={walletKind(w.kind).icon} tint="#93878A" title={w.name} subtitle="Diarsipkan" />)}
          </Card>
        </>
      )}
      <Overlay open={adding} onClose={() => setAdding(false)} title="Tambah Dompet">{adding && <WalletForm onDone={() => setAdding(false)} />}</Overlay>
    </div>
  )
}

export function WalletDetailPage() {
  const { id } = useParams()
  const s = useAppState()
  const toast = useToast()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const w = s.wallets.find((x) => x.id === id)
  if (!w) return <div><PageHeader title="Dompet" back="/lainnya/dompet" /><Card><EmptyState icon={WalletIcon} title="Dompet tidak ditemukan" action={<Link to="/lainnya/dompet"><Button variant="soft">Kembali</Button></Link>} /></Card></div>

  const k = walletKind(w.kind)
  const txs = s.transactions.filter((t) => !t.voidedAt && (t.walletId === w.id || t.toWalletId === w.id)).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  const hasHistory = s.transactions.some((t) => t.walletId === w.id || t.toWalletId === w.id)

  const remove = () => {
    try { repository.deleteWallet(w.id, { withHistory: hasHistory }); setConfirmDelete(false); toast('Dompet dihapus.'); navigate('/lainnya/dompet', { replace: true }) }
    catch (e) { setConfirmDelete(false); toast(e instanceof Error ? e.message : 'Gagal menghapus.', { kind: 'error' }) }
  }
  return (
    <div>
      <PageHeader title={w.name} subtitle={k.label} back="/lainnya/dompet" right={<Button variant="soft" size="sm" icon={<Pencil size={16} />} onClick={() => setEditing(true)}>Ubah</Button>} />
      <Card className="mb-4">
        <p className="text-sm text-muted">Saldo {w.name}</p>
        <Money value={walletBalance(w, s.transactions)} maskable className="block text-3xl font-bold" />
        <p className="mt-1 text-xs text-muted">Saldo awal {formatRupiah(w.openingBalance)}</p>
      </Card>
      <h2 className="mb-2 text-lg font-bold">Riwayat Transaksi</h2>
      {txs.length === 0 ? (
        <Card><EmptyState icon={WalletIcon} title="Belum ada transaksi" text="Transaksi dari dompet ini akan muncul di sini." /></Card>
      ) : (
        <Card className="!p-2"><div className="divide-y divide-line">{txs.slice(0, 60).map((t) => <TransactionItem key={t.id} tx={t} when="date" />)}</div></Card>
      )}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Button variant="outline" icon={w.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />} onClick={() => { repository.setWalletArchived(w.id, !w.archived); toast(w.archived ? 'Dompet diaktifkan kembali.' : 'Dompet diarsipkan.') }}>
          {w.archived ? 'Aktifkan Kembali' : 'Arsipkan Dompet'}
        </Button>
        <Button variant="outline" className="!text-expense" icon={<Trash2 size={18} />} onClick={() => setConfirmDelete(true)}>Hapus Dompet</Button>
      </div>
      {hasHistory && <p className="mt-2 text-xs text-muted">Menghapus dompet yang punya riwayat ikut menghapus transaksinya. Jika hanya ingin menyembunyikan, pakai Arsipkan.</p>}
      <Overlay open={editing} onClose={() => setEditing(false)} title="Ubah Dompet">{editing && <WalletForm id={w.id} onDone={() => setEditing(false)} />}</Overlay>
      <ConfirmDialog open={confirmDelete} title="Hapus dompet?" text={hasHistory ? `Dompet ${w.name} beserta ${txs.length} transaksinya dihapus permanen, termasuk transfer dan hutang piutang yang melibatkannya. Laporan dan saldo dompet lain bisa berubah. Tidak bisa dikembalikan kecuali ada backup.` : 'Dompet ini belum punya transaksi dan akan dihapus.'} confirmLabel="Hapus" onConfirm={remove} onCancel={() => setConfirmDelete(false)} />
    </div>
  )
}
