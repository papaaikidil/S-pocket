import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { LocalRepository, SpocketDB } from './localRepository'

let n = 0
const fresh = () => new SpocketDB(`test-${++n}-${Math.random()}`)

describe('LocalRepository', () => {
  it('pengguna baru: data awal kosong tapi siap dipakai', async () => {
    const r = new LocalRepository(fresh())
    await r.init()
    const s = r.getState()
    expect(r.mode).toBe('local')
    expect(s.status).toBe('ready')
    expect(s.transactions).toHaveLength(0)
    expect(s.wallets.length).toBeGreaterThan(0)
    expect(s.categories.length).toBeGreaterThan(0)
  })

  it('data bertahan setelah aplikasi dibuka ulang (edit, hapus, profil)', async () => {
    const db = fresh()
    const a = new LocalRepository(db)
    await a.init()
    const s0 = a.getState()
    const wallet = s0.wallets[0]!
    const cat = s0.categories.find((c) => c.type === 'expense')!
    const tx = a.addTransaction({ type: 'expense', amount: 50_000, walletId: wallet.id, categoryId: cat.id, date: new Date().toISOString(), note: 'kopi' })
    const edited = a.updateTransaction(tx.id, { type: 'expense', amount: 60_000, walletId: wallet.id, categoryId: cat.id, date: new Date().toISOString(), note: 'kopi' })
    a.updateProfile({ name: 'Mas Wildan', email: '' })
    await a.flush()

    const b = new LocalRepository(db)
    await b.init()
    const s = b.getState()
    expect(s.profile.name).toBe('Mas Wildan')
    expect(s.transactions).toHaveLength(2) // yang lama dibatalkan (reversal) + yang baru
    expect(s.transactions.find((t) => t.id === tx.id)?.voidedAt).toBeTruthy()
    expect(s.transactions.find((t) => t.id === edited.id)?.amount).toBe(60_000)
  })

  it('urungkan hapus tersimpan; reset kembali ke kondisi awal', async () => {
    const db = fresh()
    const a = new LocalRepository(db)
    await a.init()
    const s0 = a.getState()
    const tx = a.addTransaction({ type: 'income', amount: 1_000_000, walletId: s0.wallets[0]!.id, categoryId: s0.categories.find((c) => c.type === 'income')!.id, date: new Date().toISOString(), note: '' })
    a.voidTransaction(tx.id)
    a.restoreTransaction(tx.id)
    await a.flush()
    const b = new LocalRepository(db)
    await b.init()
    expect(b.getState().transactions[0]?.voidedAt).toBeFalsy()
    b.reset()
    await b.flush()
    const c = new LocalRepository(db)
    await c.init()
    expect(c.getState().transactions).toHaveLength(0)
  })

  it('muat data contoh dan impor backup tersimpan permanen', async () => {
    const db = fresh()
    const a = new LocalRepository(db)
    await a.init()
    a.loadDemo()
    await a.flush()
    const json = a.exportData()
    const count = a.getState().transactions.length
    expect(count).toBeGreaterThan(100)

    const b = new LocalRepository(db)
    await b.init()
    expect(b.getState().transactions).toHaveLength(count)

    const other = new LocalRepository(fresh())
    await other.init()
    other.importData(json)
    await other.flush()
    const again = new LocalRepository(other['db'])
    await again.init()
    expect(again.getState().transactions).toHaveLength(count)
  })

  it('jika IndexedDB gagal dibuka: jatuh ke mode memori dan memberi tahu', async () => {
    const db = fresh()
    db.open = (() => Promise.reject(new Error('blocked'))) as unknown as typeof db.open
    const r = new LocalRepository(db)
    const msgs: string[] = []
    r.subscribeErrors((m) => msgs.push(m))
    await r.init()
    expect(r.mode).toBe('memory')
    expect(r.getState().status).toBe('ready')
    expect(msgs.length).toBe(1)
  })
})
