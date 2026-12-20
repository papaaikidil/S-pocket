import { useState } from 'react'
import type { Bucket } from '../../lib/finance'
import { formatCompact, formatRupiah } from '../../lib/format'
import { niceScale } from './scale'
import { useWidth } from './useWidth'

const H = 168
const PAD = { top: 10, right: 6, bottom: 24, left: 38 }

function useGeometry(buckets: Bucket[], width: number) {
  const max = Math.max(0, ...buckets.flatMap((b) => [b.income, b.expense]))
  const scale = niceScale(max)
  const plotW = width - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const y = (v: number) => PAD.top + plotH - (v / scale.max) * plotH
  return { scale, plotW, plotH, y }
}

function Axes({ scale, y, width, buckets, plotW }: { scale: { ticks: number[] }; y: (v: number) => number; width: number; buckets: Bucket[]; plotW: number }) {
  const n = buckets.length
  const dense = n > 12
  return (
    <g>
      {scale.ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeDasharray={t === 0 ? undefined : '3 4'} />
          <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="fill-muted text-[10px]">{formatCompact(t)}</text>
        </g>
      ))}
      {buckets.map((b, i) => {
        const show = dense ? [1, 7, 14, 21, 28].includes(i + 1) : true
        if (!show) return null
        const x = PAD.left + (plotW / n) * (i + 0.5)
        return <text key={i} x={x} y={H - 6} textAnchor="middle" className="fill-muted text-[10px]">{b.label}</text>
      })}
    </g>
  )
}

function Readout({ bucket, periodHint }: { bucket?: Bucket; periodHint: string }) {
  return (
    <p className="mt-1 min-h-5 text-center text-xs text-muted" aria-live="polite">
      {bucket ? (
        <>
          <span className="font-semibold text-ink">{bucket.label}</span> · Masuk <span className="font-semibold text-income">{formatRupiah(bucket.income)}</span> · Keluar{' '}
          <span className="font-semibold text-expense">{formatRupiah(bucket.expense)}</span>
        </>
      ) : (
        periodHint
      )}
    </p>
  )
}

export function Legend() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-income" />Pemasukan</span>
      <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-expense" />Pengeluaran</span>
    </div>
  )
}

export function BarChart({ buckets }: { buckets: Bucket[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [sel, setSel] = useState<number | null>(null)
  const { scale, plotW, plotH, y } = useGeometry(buckets, width)
  const n = buckets.length
  const group = plotW / n
  const bw = Math.max(2, Math.min(10, group * 0.34))
  const empty = buckets.every((b) => b.income === 0 && b.expense === 0)

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={H} role="img" aria-label="Grafik batang arus kas pemasukan dan pengeluaran" className="block max-w-full">
        <Axes scale={scale} y={y} width={width} buckets={buckets} plotW={plotW} />
        {buckets.map((b, i) => {
          const cx = PAD.left + group * (i + 0.5)
          const hi = (b.income / scale.max) * plotH
          const he = (b.expense / scale.max) * plotH
          const active = sel === i
          return (
            <g key={i} opacity={sel === null || active ? 1 : 0.45}>
              {b.income > 0 && <rect className="bar-grow fill-income" x={cx - bw - 0.5} y={y(b.income)} width={bw} height={hi} rx={Math.min(3, bw / 2)} />}
              {b.expense > 0 && <rect className="bar-grow fill-expense" x={cx + 0.5} y={y(b.expense)} width={bw} height={he} rx={Math.min(3, bw / 2)} />}
              <rect x={PAD.left + group * i} y={PAD.top} width={group} height={plotH} fill="transparent" onClick={() => setSel(active ? null : i)} />
            </g>
          )
        })}
      </svg>
      <Readout bucket={sel === null ? undefined : buckets[sel]} periodHint={empty ? 'Belum ada transaksi pada periode ini.' : 'Ketuk batang untuk melihat detail.'} />
    </div>
  )
}

/** Kurva halus tanpa overshoot (horizontal tangent). */
function curve(points: Array<[number, number]>): string {
  if (points.length === 0) return ''
  let d = `M${points[0]![0]},${points[0]![1]}`
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!
    const [x1, y1] = points[i]!
    const mx = (x0 + x1) / 2
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`
  }
  return d
}

export function AreaChart({ buckets }: { buckets: Bucket[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [sel, setSel] = useState<number | null>(null)
  const { scale, plotW, plotH, y } = useGeometry(buckets, width)
  const n = buckets.length
  const group = plotW / n
  const px = (i: number) => PAD.left + group * (i + 0.5)
  const inc = buckets.map((b, i) => [px(i), y(b.income)] as [number, number])
  const exp = buckets.map((b, i) => [px(i), y(b.expense)] as [number, number])
  const base = y(0)
  const area = (pts: Array<[number, number]>) => `${curve(pts)} L${pts[pts.length - 1]![0]},${base} L${pts[0]![0]},${base} Z`
  const empty = buckets.every((b) => b.income === 0 && b.expense === 0)

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={H} role="img" aria-label="Grafik garis arus kas pemasukan dan pengeluaran" className="block max-w-full">
        <defs>
          <linearGradient id="g-inc" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--income)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--income)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="g-exp" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--expense)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--expense)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <Axes scale={scale} y={y} width={width} buckets={buckets} plotW={plotW} />
        <g className="chart-fade">
          <path d={area(inc)} fill="url(#g-inc)" />
          <path d={area(exp)} fill="url(#g-exp)" />
          <path d={curve(inc)} fill="none" className="stroke-income" strokeWidth={2.5} strokeLinecap="round" />
          <path d={curve(exp)} fill="none" className="stroke-expense" strokeWidth={2.5} strokeLinecap="round" />
        </g>
        {sel !== null && (
          <g>
            <line x1={px(sel)} x2={px(sel)} y1={PAD.top} y2={base} className="stroke-muted" strokeDasharray="3 3" />
            <circle cx={px(sel)} cy={inc[sel]![1]} r={4} className="fill-income stroke-surface" strokeWidth={2} />
            <circle cx={px(sel)} cy={exp[sel]![1]} r={4} className="fill-expense stroke-surface" strokeWidth={2} />
          </g>
        )}
        {buckets.map((_, i) => (
          <rect key={i} x={PAD.left + group * i} y={PAD.top} width={group} height={plotH} fill="transparent" onClick={() => setSel(sel === i ? null : i)} />
        ))}
      </svg>
      <Readout bucket={sel === null ? undefined : buckets[sel]} periodHint={empty ? 'Belum ada transaksi pada periode ini.' : 'Ketuk grafik untuk melihat detail.'} />
    </div>
  )
}
