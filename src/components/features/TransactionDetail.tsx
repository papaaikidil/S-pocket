import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Trash2, Undo2 } from 'lucide-react'
import { useAppState } from '../../hooks/useAppState'
import { repository } from '../../services/repository'
import { describeTransaction } from '../../lib/describe'
import { formatDateLong, formatTime } from '../../lib/dates'
import { formatRupiah } from '../../lib/format'
import { useToast } from '../../context/ToastContext'
import { useUi } from '../../context/UiContext'
import { CategoryBadge, TransferBadge } from '../ui/CategoryBadge'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'

const TYPE_LABEL = { income: 'Pemasukan', expense: 'Pengeluaran', transfer: 'Transfer' } as const

export function TransactionDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const state = useAppState()
  const toast = useToast()
  const { openEdit } = useUi()
  const [confirming, setConfirming] = useState(false)
  const tx = state.transactions.find((t) => t.id === id)

  if (!tx) return <p className="py-8 text-center text-muted">Transaksi tidak ditemukan.</p>
  const v = describeTransaction(tx, state)
  const d = new Date(tx.date)
  const wallet = state.wallets.find((w) => w.id === tx.walletId)?.name ?? '-'
  const toWallet = state.wallets.find((w) => w.id === tx.toWalletId)?.name
  const amountClass = tx.type === 'income' ? 'text-income' : tx.type === 'expense' ? 'text-expense' : 'text-transfer'
  const amount = tx.type === 'income' ? formatRupiah(tx.amount, { sign: true }) : tx.type === 'expense' ? `-${formatRupiah(tx.amount)}` : formatRupiah(tx.amount)

  const rows: Array<[string, string]> = [
    ['Jenis', TYPE_LABEL[tx.type]],
    ['Tanggal', `${formatDateLong(d)}, ${formatTime(d)}`],
    ...(tx.type === 'transfer'
      ? ([['Dari dompet', wallet], ['Ke dompet', toWallet ?? (tx.goalId ? 'Target tabungan (tanpa dompet)' : '-')]] as Array<[string, string]>)
      : tx.debtId
        ? ([['Terkait', v.title], ['Dompet', wallet]] as Array<[string, string]>)
        : ([['Kategori', v.title], ['Dompet', wallet]] as Array<[string, string]>)),
    ['Catatan', tx.note || '-'],
  ]

  const doVoid = () => {
    try {
      repository.voidTransaction(tx.id)
      setConfirming(false)
      onClose()
      toast('Transaksi dibatalkan, saldo disesuaikan.', {
        actionLabel: 'Urungkan',
        onAction: () => {
          try {
            repository.restoreTransaction(tx.id)
            toast('Transaksi dipulihkan.')
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Gagal memulihkan.', { kind: 'error' })
          }
        },
      })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal membatalkan transaksi.', { kind: 'error' })
    }
  }

  return (
    <div>
      <div className="flex flex-col items-center py-2 text-center">
        {v.isTransfer ? <TransferBadge size="lg" /> : <CategoryBadge icon={v.icon} color={v.color} size="lg" />}
        <p className="mt-3 text-sm text-muted">{v.title}</p>
        <p className={`tabular text-3xl font-bold ${amountClass}`}>{amount}</p>
      </div>
      <dl className="mt-3 divide-y divide-line rounded-2xl border border-line">
        {rows.map(([k, val]) => (
          <div key={k} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
            <dt className="shrink-0 text-muted">{k}</dt>
            <dd className="min-w-0 break-words text-right font-semibold">{val}</dd>
          </div>
        ))}
      </dl>
      {tx.replacesId && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Undo2 size={14} /> Hasil perubahan dari transaksi sebelumnya (riwayat lama tetap tercatat).</p>
      )}
      {tx.debtId ? (
        <Link to={`/lainnya/hutang/${tx.debtId}`} onClick={onClose} className="mt-5 block"><Button variant="soft" full>Kelola di Hutang Piutang</Button></Link>
      ) : tx.type === 'transfer' && !tx.toWalletId && tx.goalId ? (
        <Link to={`/lainnya/target/${tx.goalId}`} onClick={onClose} className="mt-5 block"><Button variant="soft" full>Kelola di Target Tabungan</Button></Link>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="soft" icon={<Pencil size={18} />} onClick={() => { onClose(); openEdit(tx.id) }}>Ubah</Button>
          <Button variant="outline" className="!text-expense" icon={<Trash2 size={18} />} onClick={() => setConfirming(true)}>Hapus</Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title="Hapus transaksi?"
        text="Transaksi akan dibatalkan dan saldo disesuaikan. Riwayatnya tetap tercatat, dan kamu bisa mengurungkannya sesaat setelah dihapus."
        confirmLabel="Hapus"
        onConfirm={doVoid}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}
