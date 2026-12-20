const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** 24580000 -> "24.580.000" */
export const formatNumber = (n: number): string => nf.format(Math.round(n))

/** 24580000 -> "Rp 24.580.000"; negatif -> "-Rp 350.000" */
export function formatRupiah(n: number, opts: { sign?: boolean } = {}): string {
  const abs = formatNumber(Math.abs(n))
  if (n < 0) return `-Rp ${abs}`
  return `${opts.sign && n > 0 ? '+' : ''}Rp ${abs}`
}

/** 15000000 -> "15 jt", 500000 -> "500 rb" (untuk sumbu grafik) */
export function formatCompact(n: number): string {
  const abs = Math.abs(n)
  const trim = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')
  if (abs >= 1_000_000_000) return `${trim(n / 1_000_000_000)} M`
  if (abs >= 1_000_000) return `${trim(n / 1_000_000)} jt`
  if (abs >= 1_000) return `${trim(n / 1_000)} rb`
  return String(Math.round(n))
}

/** Ambil hanya digit dari input pengguna, kembalikan bilangan bulat (0 jika kosong). */
export function parseAmount(input: string): number {
  const digits = input.replace(/\D/g, '').slice(0, 12)
  return digits ? Number(digits) : 0
}

export function formatPercent(n: number, digits = 1): string {
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits }).format(n)}%`
}

export const MASKED = 'Rp ••••••••'
