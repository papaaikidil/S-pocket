import { describeTransaction } from '../../lib/describe'
import { formatDateShort, formatTime } from '../../lib/dates'
import { formatRupiah } from '../../lib/format'
import { useAppState } from '../../hooks/useAppState'
import { useUi } from '../../context/UiContext'
import { CategoryBadge, TransferBadge } from '../ui/CategoryBadge'
import type { Transaction } from '../../types'

export function TransactionItem({ tx, when = 'time' }: { tx: Transaction; when?: 'time' | 'date' }) {
  const state = useAppState()
  const { openDetail } = useUi()
  const v = describeTransaction(tx, state)
  const d = new Date(tx.date)
  const amountClass = tx.type === 'income' ? 'text-income' : tx.type === 'expense' ? 'text-expense' : 'text-transfer'
  const amount = tx.type === 'income' ? formatRupiah(tx.amount, { sign: true }) : tx.type === 'expense' ? `-${formatRupiah(tx.amount)}` : formatRupiah(tx.amount)
  const isToday = formatDateShort(d) === formatDateShort(new Date())
  const meta = when === 'date' ? (isToday ? `Hari ini, ${formatTime(d)}` : formatDateShort(d)) : formatTime(d)

  return (
    <button
      onClick={() => openDetail(tx.id)}
      className="press-card press flex w-full items-center gap-3 rounded-2xl px-1 py-2.5 text-left"
      aria-label={`${v.title}, ${amount}, ${formatDateShort(d)}`}
    >
      {v.isTransfer ? <TransferBadge /> : <CategoryBadge icon={v.icon} color={v.color} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{v.title}</span>
        <span className="block truncate text-sm text-muted">{v.subtitle}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className={`tabular block font-bold ${amountClass}`}>{amount}</span>
        <span className="block text-xs text-muted">{meta}</span>
      </span>
    </button>
  )
}
