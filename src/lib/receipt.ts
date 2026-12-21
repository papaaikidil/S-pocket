/** Penguraian teks hasil OCR struk belanja menjadi nominal, tanggal, toko, dan saran kategori. Semua tebakan; pengguna wajib memeriksa. */

export interface ReceiptGuess {
  /** Nominal total yang paling mungkin (0 jika tidak ketemu). */
  total: number
  /** Nominal lain yang mungkin, untuk dipilih pengguna bila tebakan utama salah. */
  alternatives: number[]
  /** yyyy-mm-dd, atau '' bila tidak ketemu. */
  date: string
  merchant: string
  /** Id kategori bawaan (c-food dst.), atau '' bila tidak yakin. */
  categoryId: string
}

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3, apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6,
  jul: 7, juli: 7, agu: 8, agt: 8, agus: 8, agustus: 8, aug: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10,
  nov: 11, nop: 11, november: 11, nopember: 11, des: 12, desember: 12, dec: 12,
}

/** Ubah "125.000", "125,000", "125.000,00", "Rp125000" menjadi bilangan bulat rupiah; NaN bila bukan nominal. */
export function parseAmountToken(raw: string): number {
  let s = raw.replace(/rp\.?/gi, '').replace(/\s+/g, '').replace(/[^\d.,]/g, '')
  if (!/\d/.test(s)) return NaN
  // Buang desimal ",00" / ".00" / ",50" di ujung.
  s = s.replace(/[.,]\d{2}$/, (m, off: number) => (off > 0 && /^[.,]\d{2}$/.test(m) && !/[.,]\d{3}$/.test(s) ? '' : m))
  s = s.replace(/[.,]/g, '')
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}

const AMOUNT_RE = /(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|(?:rp\.?\s*)\d+(?:[.,]\d{2})?|\b\d{4,9}\b/gi

function amountsIn(line: string): number[] {
  const out: number[] = []
  for (const m of line.matchAll(AMOUNT_RE)) {
    const n = parseAmountToken(m[0])
    if (Number.isFinite(n) && n >= 100 && n < 1_000_000_000) out.push(n)
  }
  return out
}

const TIER1 = /(grand\s*total|total\s*(bayar|belanja|akhir|tagihan|pembayaran)|jumlah\s*(bayar|tagihan|akhir)|total\s*harus|amount\s*due|net\s*total)/i
const TIER2 = /(^|\s)(total|jumlah|tagihan|ttl|tot)(\s|:|$)/i
const NOT_TOTAL = /(sub\s*-?\s*total|subtotal|diskon|discount|potongan|ppn|pajak|tax|service|kembali|kembalian|change|tunai|cash|bayar\s*:|dibayar|voucher|promo|hemat|poin|point|saldo|no\.?\s*(struk|trx|transaksi)|npwp|telp|tlp|hp\b)/i

export function parseTotal(lines: string[]): { total: number; alternatives: number[] } {
  const scored = new Map<number, number>()
  const add = (n: number, w: number) => scored.set(n, Math.max(scored.get(n) ?? 0, w))
  lines.forEach((line, i) => {
    const nums = amountsIn(line)
    const tier = TIER1.test(line) ? 100 : TIER2.test(line) && !NOT_TOTAL.test(line) ? 70 : 0
    if (tier) {
      // Nominal biasanya di baris yang sama, kadang di baris berikutnya.
      const found = nums.length ? nums : amountsIn(lines[i + 1] ?? '')
      if (found.length) add(found[found.length - 1]!, tier)
    } else if (!NOT_TOTAL.test(line)) {
      for (const n of nums) add(n, 10)
    }
    // "Tunai/Bayar" menunjukkan uang yang diserahkan; bila sama dengan total dia mengonfirmasi, jadi tak dihitung.
  })
  const ranked = [...scored.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  if (!ranked.length) return { total: 0, alternatives: [] }
  const top = ranked[0]!
  const alt = ranked.slice(1).map(([n]) => n).filter((n) => n !== top[0]).slice(0, 4)
  return { total: top[0], alternatives: alt }
}

function pad(n: number) { return String(n).padStart(2, '0') }
function valid(y: number, m: number, d: number, today: Date): string {
  if (y < 100) y += 2000
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000) return ''
  const dt = new Date(y, m - 1, d)
  if (dt.getMonth() !== m - 1 || dt.getDate() !== d) return ''
  const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  if (dt >= limit) return ''
  return `${y}-${pad(m)}-${pad(d)}`
}

export function parseDate(text: string, today = new Date()): string {
  let m = text.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (m) { const v = valid(+m[1]!, +m[2]!, +m[3]!, today); if (v) return v }
  m = text.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2,4})\b/)
  if (m) { const v = valid(+m[3]!, +m[2]!, +m[1]!, today); if (v) return v }
  m = text.match(/\b(\d{1,2})[\s-]*([A-Za-z]{3,10})[\s-,.]*(\d{2,4})\b/)
  if (m) { const mo = MONTHS[m[2]!.toLowerCase()]; if (mo) { const v = valid(+m[3]!, mo, +m[1]!, today); if (v) return v } }
  return ''
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|\s)([a-zà-ÿ])/g, (_, a: string, b: string) => a + b.toUpperCase())
}

export function parseMerchant(lines: string[]): string {
  for (const line of lines.slice(0, 6)) {
    const t = line.replace(/[^A-Za-z0-9 &.'-]/g, ' ').replace(/\s+/g, ' ').trim()
    const letters = (t.match(/[A-Za-z]/g) ?? []).length
    if (letters < 3 || letters / Math.max(t.length, 1) < 0.6) continue
    if (/(jl\.?|jalan|telp|tlp|npwp|struk|kasir|tanggal|\d{5,})/i.test(t)) continue
    return titleCase(t).slice(0, 40)
  }
  return ''
}

const CATEGORY_HINTS: Array<[string, RegExp]> = [
  ['c-health', /(apotek|apotik|farma|klinik|rumah sakit|\brs\b|dokter|kimia farma|guardian|century)/i],
  ['c-transport', /(spbu|pertamina|shell|bensin|pertalite|pertamax|solar|parkir|tol\b|grab|gojek)/i],
  ['c-food', /(resto|restoran|warung|cafe|kafe|coffee|kopi|bakery|roti|bakso|mie|nasi|ayam|geprek|pizza|burger|kfc|mcd|mcdonald|starbucks|makan|minum)/i],
  ['c-shop', /(indomaret|alfamart|alfamidi|superindo|supermarket|hypermart|transmart|lotte|giant|mart\b|minimarket|swalayan|toko)/i],
  ['c-data', /(pulsa|paket data|telkomsel|indosat|xl\b|smartfren|tri\b)/i],
  ['c-bills', /(pln|listrik|pdam|air\b|bpjs|indihome|telkom|token)/i],
  ['c-edu', /(buku|gramedia|sekolah|kursus|alat tulis|atk)/i],
  ['c-fun', /(bioskop|cinema|xxi|cgv|game|tiket|wisata)/i],
]

export function guessCategory(text: string): string {
  for (const [id, re] of CATEGORY_HINTS) if (re.test(text)) return id
  return ''
}

export function parseReceipt(text: string, today = new Date()): ReceiptGuess {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const { total, alternatives } = parseTotal(lines)
  return { total, alternatives, date: parseDate(text, today), merchant: parseMerchant(lines), categoryId: guessCategory(lines.slice(0, 3).join(' ')) || guessCategory(text) }
}
