/** Skala sumbu-y "rapi": 0, 5 jt, 10 jt, 15 jt, ... dengan maksimal ~4 garis. */
export function niceScale(maxValue: number, maxTicks = 4): { max: number; ticks: number[] } {
  if (maxValue <= 0) return { max: 1, ticks: [0] }
  const rough = maxValue / maxTicks
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const step = ([1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow)
  const top = Math.ceil(maxValue / step) * step
  const ticks: number[] = []
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v))
  return { max: top, ticks }
}
