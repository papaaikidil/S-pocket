import { BellOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAppState, useNow } from '../../hooks/useAppState'
import { budgetUsage } from '../../lib/finance'
import { formatPercent, formatRupiah } from '../../lib/format'
import { CategoryBadge } from '../ui/CategoryBadge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/States'
import { STATUS_LABEL, STATUS_TEXT } from '../ui/Progress'

export interface BudgetAlert {
  id: string
  name: string
  color: string
  icon: Parameters<typeof CategoryBadge>[0]['icon']
  pct: number
  spent: number
  limit: number
  status: 'warning' | 'danger'
}

/** Peringatan anggaran yang mendekati/melewati batas, dihitung dari transaksi nyata. */
export function useBudgetAlerts(): BudgetAlert[] {
  const s = useAppState()
  const now = useNow()
  return s.budgets
    .map((b) => {
      const u = budgetUsage(b, s.transactions, now)
      const c = s.categories.find((x) => x.id === b.categoryId)
      return { b, u, c }
    })
    .filter((x): x is { b: typeof x.b; u: typeof x.u & { status: 'warning' | 'danger' }; c: NonNullable<typeof x.c> } => !!x.c && x.u.status !== 'normal')
    .sort((a, b) => b.u.pct - a.u.pct)
    .map(({ b, u, c }) => ({ id: b.id, name: c.name, color: c.color, icon: c.icon, pct: u.pct, spent: u.spent, limit: b.limit, status: u.status }))
}

export function Notifications({ onClose }: { onClose: () => void }) {
  const alerts = useBudgetAlerts()
  const navigate = useNavigate()

  if (alerts.length === 0) {
    return <EmptyState icon={BellOff} title="Belum ada notifikasi" text="Peringatan muncul saat pengeluaran mendekati atau melewati batas anggaran." />
  }
  return (
    <div>
      <ul className="space-y-2">
        {alerts.map((a) => (
          <li key={a.id} className="flex items-center gap-3 rounded-2xl border border-line p-3">
            <CategoryBadge icon={a.icon} color={a.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{a.name}</p>
              <p className="text-sm text-muted">
                {formatRupiah(a.spent)} dari {formatRupiah(a.limit)}
              </p>
            </div>
            <div className="text-right">
              <p className={`text-sm font-bold ${STATUS_TEXT[a.status]}`}>{formatPercent(Math.round(a.pct), 0)}</p>
              <p className={`text-xs ${STATUS_TEXT[a.status]}`}>{STATUS_LABEL[a.status]}</p>
            </div>
          </li>
        ))}
      </ul>
      <Button
        variant="soft"
        full
        className="mt-4"
        onClick={() => {
          onClose()
          setTimeout(() => navigate('/lainnya/anggaran'), 80)
        }}
      >
        Buka Anggaran
      </Button>
    </div>
  )
}
