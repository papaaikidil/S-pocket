import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { useEffect, useId, useRef } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { formatNumber, parseAmount } from '../../lib/format'

/** Tab pil, mis. Harian / Mingguan / Bulanan / Tahunan */
export function Segmented<T extends string>({
  value, options, onChange, label,
}: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto rounded-full bg-peach/70 p-1 scrollbar-none">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`press min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold transition-colors ${
            o.value === value ? 'bg-primary text-white shadow-sm' : 'text-accent'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`press min-h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${
        active ? 'bg-peach text-accent ring-1 ring-primary-soft/40' : 'border border-line bg-surface text-muted'
      }`}
    >
      {children}
    </button>
  )
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold">{label}</label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-sm font-medium text-expense">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

const inputBase =
  'w-full min-h-12 rounded-2xl border border-line bg-field px-4 text-base outline-none transition-colors placeholder:text-muted/70 focus:border-primary-soft'

export function TextInput({ className = '', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={`${inputBase} ${className}`} />
}

export function TextArea({ className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={`${inputBase} min-h-24 resize-none py-3 ${className}`} />
}

export function AmountInput({ value, onChange, id, invalid, autoFocus }: { value: number; onChange: (n: number) => void; id?: string; invalid?: boolean; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  // Fokus ditunda sampai animasi jendela selesai: keyboard yang muncul saat animasi berjalan
  // mengubah tinggi layar di tengah gerakan dan membuatnya patah-patah.
  useEffect(() => {
    if (!autoFocus) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), reduced ? 0 : 320)
    return () => clearTimeout(t)
  }, [autoFocus])
  return (
    <div className={`flex min-h-14 items-center gap-2 rounded-2xl border bg-field px-4 transition-colors focus-within:border-primary-soft ${invalid ? 'border-expense' : 'border-line'}`}>
      <span className="text-lg font-semibold text-muted">Rp</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        ref={ref}
        placeholder="0"
        aria-invalid={invalid}
        value={value > 0 ? formatNumber(value) : ''}
        onChange={(e) => onChange(parseAmount(e.target.value))}
        className="tabular min-w-0 flex-1 bg-transparent text-2xl font-bold outline-none focus-visible:outline-none placeholder:text-muted/50"
      />
    </div>
  )
}

/** Baris pilihan bergaya kartu, memakai <select> asli (nyaman di HP, bisa diakses). */
export function PickerField({
  value, onChange, options, placeholder, leading, id, invalid,
}: {
  value: string
  onChange: (v: string) => void
  options: Array<{ value: string; label: string; disabled?: boolean }>
  placeholder: string
  leading?: ReactNode
  id?: string
  invalid?: boolean
}) {
  const selected = options.find((o) => o.value === value)
  return (
    <div className={`relative flex min-h-12 items-center gap-3 rounded-2xl border bg-field px-4 ${invalid ? 'border-expense' : 'border-line'}`}>
      {leading}
      <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-muted/70'}`}>{selected?.label ?? placeholder}</span>
      <ChevronRight size={18} className="shrink-0 text-muted" />
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      >
        <option value="" disabled>{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}

/** Dropdown ringkas untuk filter (mis. "Bulan Ini ⌄") */
export function SelectPill({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; label: string }) {
  const selected = options.find((o) => o.value === value)
  return (
    <div className="relative inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface pl-4 pr-3 text-sm font-semibold">
      <span className="max-w-40 truncate">{selected?.label}</span>
      <ChevronDown size={16} className="text-muted" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  const id = useId()
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-line'}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}
