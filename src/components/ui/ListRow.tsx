import type { ReactNode } from 'react'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

interface Props {
  to?: string
  onClick?: () => void
  icon?: LucideIcon
  tint?: string
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  chevron?: boolean
}

/** Baris menu/daftar: ikon berwarna, judul, subjudul, panah. */
export function ListRow({ to, onClick, icon: Icon, tint = '#8D4654', leading, title, subtitle, trailing, chevron = true }: Props) {
  const body = (
    <>
      {leading ?? (Icon && (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor: `${tint}26`, color: tint }}><Icon size={22} /></span>
      ))}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate font-semibold">{title}</span>
        {subtitle && <span className="block truncate text-sm text-muted">{subtitle}</span>}
      </span>
      {trailing}
      {chevron && <ChevronRight size={18} className="shrink-0 text-muted" />}
    </>
  )
  const cls = 'press-card press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5'
  return to ? <Link to={to} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls}>{body}</button>
}
