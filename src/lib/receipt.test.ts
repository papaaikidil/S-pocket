import { describe, expect, it } from 'vitest'
import { guessCategory, parseAmountToken, parseDate, parseMerchant, parseReceipt, parseTotal } from './receipt'

const today = new Date(2026, 11, 21)

describe('parseAmountToken', () => {
  it.each([
    ['125.000', 125000], ['Rp 125.000', 125000], ['125.000,00', 125000], ['125,000', 125000],
    ['1.250.000', 1250000], ['Rp125000', 125000], ['12.500', 12500], ['45.000,50', 45000],
  ])('%s -> %i', (raw, n) => expect(parseAmountToken(raw)).toBe(n))
  it('bukan nominal', () => expect(parseAmountToken('abc')).toBeNaN())
})

describe('parseTotal', () => {
  it('memilih TOTAL, bukan subtotal/tunai/kembali', () => {
    const r = parseTotal(['SUBTOTAL 90.000', 'PPN 9.900', 'TOTAL 99.900', 'TUNAI 100.000', 'KEMBALI 100'])
    expect(r.total).toBe(99900)
  })
  it('grand total menang atas total', () => {
    expect(parseTotal(['TOTAL 50.000', 'GRAND TOTAL 55.000']).total).toBe(55000)
  })
  it('nominal di baris berikutnya', () => {
    expect(parseTotal(['Total Bayar', 'Rp 87.500']).total).toBe(87500)
  })
  it('tanpa kata total: ambil terbesar', () => {
    expect(parseTotal(['Nasi 15.000', 'Es teh 5.000', 'Ayam 25.000']).total).toBe(25000)
  })
  it('kosong', () => expect(parseTotal(['halo dunia']).total).toBe(0))
})

describe('parseDate', () => {
  it('dd/mm/yyyy', () => expect(parseDate('Tgl 05/12/2026 10:22', today)).toBe('2026-12-05'))
  it('dd-mm-yy', () => expect(parseDate('05-12-26', today)).toBe('2026-12-05'))
  it('yyyy-mm-dd', () => expect(parseDate('2026-11-30', today)).toBe('2026-11-30'))
  it('nama bulan', () => expect(parseDate('12 Des 2026', today)).toBe('2026-12-12'))
  it('menolak tanggal masa depan dan tidak valid', () => {
    expect(parseDate('25/12/2026', today)).toBe('')
    expect(parseDate('31/02/2026', today)).toBe('')
  })
})

describe('merchant & kategori', () => {
  it('toko dari baris awal', () => expect(parseMerchant(['INDOMARET', 'Jl. Raya 12'])).toBe('Indomaret'))
  it('kategori', () => {
    expect(guessCategory('INDOMARET')).toBe('c-shop')
    expect(guessCategory('Apotek Sehat')).toBe('c-health')
    expect(guessCategory('xyz')).toBe('')
  })
})

describe('parseReceipt', () => {
  it('struk lengkap', () => {
    const r = parseReceipt('ALFAMART\nJl. Merdeka 5\n05/12/2026 10:22\nSusu 12.000\nRoti 8.500\nTOTAL 20.500\nTUNAI 50.000\nKEMBALI 29.500', today)
    expect(r).toMatchObject({ total: 20500, date: '2026-12-05', merchant: 'Alfamart', categoryId: 'c-shop' })
  })
})
