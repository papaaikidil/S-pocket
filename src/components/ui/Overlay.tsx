import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { HOLD_ANIMATION, startAnimationsAfterPaint } from '../../lib/motion'

interface OverlayProps {
  open: boolean
  onClose: () => void
  /** sheet = naik dari bawah (HP) / jendela tengah (desktop); modal = selalu di tengah */
  variant?: 'sheet' | 'modal'
  title?: string
  children: ReactNode
}

let openCount = 0

/**
 * Tombol Back (Android/browser) menutup jendela paling atas saja.
 * `history.back()` yang kita panggil sendiri saat jendela ditutup lewat tombol X diabaikan lewat `programmatic`.
 */
interface StackEntry { close: () => void; popped: boolean }
const stack: StackEntry[] = []
let programmatic = 0
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (programmatic > 0) {
      programmatic--
      return
    }
    const top = stack[stack.length - 1]
    if (top) {
      top.popped = true
      top.close()
    }
  })
}

/** Jendela dengan animasi masuk dan keluar. Tombol Back Android menutup jendela, bukan keluar dari halaman. */
export function Overlay({ open, onClose, variant = 'sheet', title, children }: OverlayProps) {
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  // Isi terakhir dipertahankan selama animasi keluar supaya jendela tidak mengempis.
  const lastChildren = useRef(children)
  if (open) lastChildren.current = children

  // Dipasang langsung saat render (tanpa putaran render tambahan lewat effect).
  if (open && (!mounted || closing)) {
    setMounted(true)
    setClosing(false)
  }
  const backdropRef = useRef<HTMLDivElement>(null)
  // Animasi masuk dimulai setelah isi jendela selesai digambar (lihat lib/motion).
  useLayoutEffect(() => {
    if (!open || !mounted) return
    return startAnimationsAfterPaint(backdropRef.current, panelRef.current)
  }, [open, mounted])

  useEffect(() => {
    if (open) return
    if (!mounted) return
    setClosing(true)
    const t = setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, reduced ? 0 : 210)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Kunci scroll halaman, Escape, dan tombol Back.
  useEffect(() => {
    if (!open) return
    openCount++
    // Mengunci scroll memaksa hitung ulang tata letak seluruh halaman; ditunda sampai animasi masuk selesai
    // agar frame pertama (yang paling berat) tidak ikut terbebani.
    const lock = setTimeout(() => { if (openCount > 0) document.body.style.overflow = 'hidden' }, 320)
    const prevFocus = document.activeElement as HTMLElement | null
    panelRef.current?.focus({ preventScroll: true })

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)

    const entry: StackEntry = { close: () => onCloseRef.current(), popped: false }
    stack.push(entry)
    history.pushState({ ...(history.state ?? {}), __overlay: true }, '')

    return () => {
      clearTimeout(lock)
      document.removeEventListener('keydown', onKey)
      const i = stack.indexOf(entry)
      if (i >= 0) stack.splice(i, 1)
      if (!entry.popped && history.state?.__overlay) {
        programmatic++
        history.back()
      }
      if (--openCount === 0) document.body.style.overflow = ''
      prevFocus?.focus?.({ preventScroll: true })
    }
  }, [open])

  const onDown = useCallback((e: PointerEvent) => {
    if (variant !== 'sheet' || window.matchMedia('(min-width: 1024px)').matches) return
    drag.current = { y: e.clientY, dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }, [variant])
  const onMove = useCallback((e: PointerEvent) => {
    if (!drag.current || !panelRef.current) return
    const dy = Math.max(0, e.clientY - drag.current.y)
    drag.current.dy = dy
    panelRef.current.style.setProperty('--drag', `${dy}px`)
  }, [])
  const onUp = useCallback(() => {
    const d = drag.current
    drag.current = null
    if (!d || !panelRef.current) return
    if (d.dy > 110) onCloseRef.current()
    else panelRef.current.style.setProperty('--drag', '0px')
  }, [])

  if (!mounted) return null
  const isSheet = variant === 'sheet'

  return (
    <div className={`fixed inset-0 z-50 flex justify-center ${isSheet ? 'items-end lg:items-center' : 'items-center px-5'}`}>
      <div
        ref={backdropRef}
        style={HOLD_ANIMATION}
        className={`absolute inset-0 bg-[var(--overlay)] ${closing ? 'anim-overlay-out' : 'anim-overlay-in'}`}
        onClick={() => onCloseRef.current()}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={isSheet ? { ...HOLD_ANIMATION, transform: 'translateY(var(--drag, 0px))', transition: drag.current ? 'none' : 'transform 200ms var(--ease-out)' } : HOLD_ANIMATION}
        className={`relative flex w-full flex-col bg-surface shadow-[0_-8px_40px_rgba(48,39,42,0.18)] outline-none will-change-transform ${
          isSheet
            ? 'max-h-[92dvh] max-w-lg rounded-t-[28px] lg:max-h-[88dvh] lg:rounded-[28px]'
            : 'max-w-sm rounded-[24px]'
        } ${closing ? (isSheet ? 'anim-sheet-out' : 'anim-modal-out') : isSheet ? 'anim-sheet-in' : 'anim-modal-in'}`}
      >
        {isSheet && (
          <div
            className="touch-none select-none px-5 pt-2.5"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line lg:hidden" />
            <div className="flex items-center justify-between pb-3">
              <h2 className="text-xl font-bold">{title}</h2>
              <button
                aria-label="Tutup"
                onClick={() => onCloseRef.current()}
                onPointerDown={(e) => e.stopPropagation()}
                className="press grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-peach"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        )}
        <div className={isSheet ? 'overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]' : 'p-6'}>{open ? children : lastChildren.current}</div>
      </div>
    </div>
  )
}
