import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export function PageHeader({ title, back, right, subtitle }: { title: string; back?: string; right?: ReactNode; subtitle?: string }) {
  const navigate = useNavigate()
  return (
    <header className="mb-4 flex items-center gap-3">
      {back && (
        <button
          aria-label="Kembali"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(back))}
          className="press -ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-peach"
        >
          <ArrowLeft size={22} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold">{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </header>
  )
}
