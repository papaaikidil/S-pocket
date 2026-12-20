import { useEffect, useState } from 'react'
import type { BudgetStatus } from '../../types'

const FILL: Record<BudgetStatus | 'goal', string> = {
  normal: 'bg-yellow',
  warning: 'bg-orange',
  danger: 'bg-expense',
  goal: 'bg-gradient-to-r from-primary-soft to-primary',
}

export const STATUS_LABEL: Record<BudgetStatus, string> = {
  normal: 'Aman',
  warning: 'Hampir habis',
  danger: 'Terlampaui',
}
export const STATUS_TEXT: Record<BudgetStatus, string> = {
  normal: 'text-muted',
  warning: 'text-[#C77A2E] dark:text-orange',
  danger: 'text-expense',
}

/** Bar kemajuan; terisi dengan animasi (transform, bukan width). */
export function ProgressBar({ pct, tone, label }: { pct: number; tone: BudgetStatus | 'goal'; label: string }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setV(Math.max(0, Math.min(100, pct)) / 100))
    return () => cancelAnimationFrame(id)
  }, [pct])
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(100, pct))}
      className="h-2.5 overflow-hidden rounded-full bg-peach"
    >
      <div className={`bar-fill h-full w-full rounded-full ${FILL[tone]}`} style={{ transform: `scaleX(${v})` }} />
    </div>
  )
}
