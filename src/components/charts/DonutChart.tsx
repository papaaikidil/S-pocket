import type { Slice } from '../../lib/finance'
import { formatRupiah } from '../../lib/format'

const SIZE = 150
const STROKE = 22
const R = (SIZE - STROKE) / 2
const C = 2 * Math.PI * R

export function DonutChart({ slices, total, centerLabel = 'Total' }: { slices: Slice[]; total: number; centerLabel?: string }) {
  let offset = 0
  const gap = slices.length > 1 ? 2.5 : 0
  return (
    <div className="relative mx-auto shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Grafik donat pengeluaran per kategori" className="-rotate-90 chart-fade">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" strokeWidth={STROKE} className="stroke-peach" />
        {slices.map((s) => {
          const len = Math.max(0, (s.percent / 100) * C - gap)
          const el = (
            <circle
              key={s.id}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth={STROKE}
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-offset}
            />
          )
          offset += (s.percent / 100) * C
          return el
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
        <div>
          <p className="text-[11px] text-muted">{centerLabel}</p>
          <p className="tabular text-[13px] font-bold leading-tight">{total > 0 ? formatRupiah(total) : '—'}</p>
        </div>
      </div>
    </div>
  )
}
