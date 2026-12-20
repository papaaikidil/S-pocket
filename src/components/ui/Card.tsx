import type { HTMLAttributes, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`rounded-[20px] border border-line bg-surface p-4 shadow-soft ${className}`} />
}

export function SectionHeader({ title, subtitle, to, action }: { title: string; subtitle?: ReactNode; to?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-bold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
      {to && (
        <Link to={to} className="press -mr-1 inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1 py-0.5 text-sm font-semibold text-accent">
          Lihat Semua <ChevronRight size={16} />
        </Link>
      )}
    </div>
  )
}
