import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'outline'
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'sm'
  full?: boolean
  icon?: ReactNode
}

const styles: Record<Variant, string> = {
  primary: 'bg-primary text-white shadow-[0_6px_16px_rgba(141,70,84,0.25)] hover:brightness-105',
  soft: 'bg-peach text-accent hover:brightness-95',
  ghost: 'text-accent hover:bg-peach',
  outline: 'border border-line bg-surface text-ink hover:bg-peach/60',
  danger: 'bg-expense text-white hover:brightness-105',
}

export function Button({ variant = 'primary', size = 'md', full, icon, className = '', children, ...rest }: Props) {
  return (
    <button
      {...rest}
      className={`press inline-flex items-center justify-center gap-2 rounded-2xl font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
        size === 'md' ? 'min-h-12 px-5 text-base' : 'min-h-9 px-3.5 text-sm'
      } ${full ? 'w-full' : ''} ${styles[variant]} ${className}`}
    >
      {icon}
      {children}
    </button>
  )
}
