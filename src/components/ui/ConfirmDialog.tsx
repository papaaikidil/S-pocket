import type { LucideIcon } from 'lucide-react'
import { Trash2 } from 'lucide-react'
import { Overlay } from './Overlay'
import { Button } from './Button'

interface Props {
  open: boolean
  title: string
  text: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  icon?: LucideIcon
  tone?: 'danger' | 'primary'
}

/** Jendela konfirmasi di tengah layar (scale + fade). */
export function ConfirmDialog({ open, title, text, confirmLabel, onConfirm, onCancel, icon: Icon = Trash2, tone = 'danger' }: Props) {
  return (
    <Overlay open={open} onClose={onCancel} variant="modal" title={title}>
      <div className="flex flex-col items-center text-center">
        <span className={`mb-4 grid h-16 w-16 place-items-center rounded-full ${tone === 'danger' ? 'bg-expense-bg text-expense' : 'bg-peach text-accent'}`}>
          <Icon size={28} />
        </span>
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="mt-2 text-sm text-muted">{text}</p>
        <div className="mt-6 grid w-full grid-cols-2 gap-3">
          <Button type="button" variant="outline" onClick={onCancel}>Batal</Button>
          <Button type="button" variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </Overlay>
  )
}
