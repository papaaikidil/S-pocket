import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { HOLD_ANIMATION, startAnimationsAfterPaint } from '../lib/motion'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'

type Kind = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  message: string
  kind: Kind
  actionLabel?: string
  onAction?: () => void
  closing?: boolean
}
interface ToastOptions {
  kind?: Kind
  actionLabel?: string
  onAction?: () => void
}

const Ctx = createContext<((message: string, opts?: ToastOptions) => void) | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, closing: true } : t)))
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 180)
  }, [])

  const show = useCallback(
    (message: string, opts: ToastOptions = {}) => {
      const id = nextId.current++
      setItems((list) => [...list.slice(-1), { id, message, kind: opts.kind ?? 'success', ...opts }])
      setTimeout(() => dismiss(id), opts.actionLabel ? 6500 : 3800)
    },
    [dismiss],
  )

  const value = useMemo(() => show, [show])

  return (
    <Ctx.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-[45] flex flex-col items-center gap-2 px-4 bottom-[calc(env(safe-area-inset-bottom)+92px)] lg:bottom-6"
        role="status"
        aria-live="polite"
      >
        {items.map((t) => {
          const Icon = t.kind === 'success' ? CircleCheck : t.kind === 'error' ? CircleAlert : Info
          const tone =
            t.kind === 'success' ? 'bg-income-bg text-income' : t.kind === 'error' ? 'bg-expense-bg text-expense' : 'bg-peach text-accent'
          return (
            <div
              key={t.id}
              style={HOLD_ANIMATION}
              ref={(el) => { if (el && !el.dataset.started) { el.dataset.started = '1'; startAnimationsAfterPaint(el) } }}
              className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[0_8px_28px_rgba(48,39,42,0.16)] ${t.closing ? 'anim-toast-out' : 'anim-toast-in'}`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone}`}>
                <Icon size={18} />
              </span>
              <p className="min-w-0 flex-1 text-sm font-medium">{t.message}</p>
              {t.actionLabel && (
                <button
                  className="press shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-accent"
                  onClick={() => {
                    t.onAction?.()
                    dismiss(t.id)
                  }}
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useToast harus di dalam ToastProvider')
  return v
}
