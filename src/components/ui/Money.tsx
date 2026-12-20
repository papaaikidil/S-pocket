import { formatRupiah, MASKED } from '../../lib/format'
import { useCountUp } from '../../hooks/useCountUp'
import { usePrefs } from '../../context/PrefsContext'

/** Nominal rupiah; bisa disembunyikan sesuai preferensi "sembunyikan saldo". */
export function Money({ value, sign, maskable, className = '' }: { value: number; sign?: boolean; maskable?: boolean; className?: string }) {
  const { hideBalance } = usePrefs()
  return <span className={`tabular ${className}`}>{maskable && hideBalance ? MASKED : formatRupiah(value, { sign })}</span>
}

/** Nominal dengan animasi hitung naik singkat. */
export function CountUpMoney({ id, value, maskable, className = '' }: { id: string; value: number; maskable?: boolean; className?: string }) {
  const { hideBalance } = usePrefs()
  const shown = useCountUp(id, value)
  return <span className={`tabular ${className}`}>{maskable && hideBalance ? MASKED : formatRupiah(shown)}</span>
}
