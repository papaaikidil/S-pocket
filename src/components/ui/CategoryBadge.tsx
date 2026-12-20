import { ArrowLeftRight } from 'lucide-react'
import { ICONS } from '../../lib/icons'
import type { IconKey } from '../../types'

interface Props {
  icon: IconKey
  color: string
  size?: 'sm' | 'md' | 'lg'
}

const SIZES = { sm: ['h-8 w-8 rounded-xl', 16], md: ['h-11 w-11 rounded-2xl', 22], lg: ['h-14 w-14 rounded-[20px]', 28] } as const

export function CategoryBadge({ icon, color, size = 'md' }: Props) {
  const Icon = ICONS[icon]
  const [box, px] = SIZES[size]
  return (
    <span className={`grid shrink-0 place-items-center ${box}`} style={{ backgroundColor: `${color}26`, color }} aria-hidden>
      <Icon size={px} strokeWidth={2.1} />
    </span>
  )
}

export function TransferBadge({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const [box, px] = SIZES[size]
  return (
    <span className={`grid shrink-0 place-items-center bg-transfer-bg text-transfer ${box}`} aria-hidden>
      <ArrowLeftRight size={px} strokeWidth={2.1} />
    </span>
  )
}
