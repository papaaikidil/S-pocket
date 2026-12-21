import Dexie, { type Table } from 'dexie'
import type { AppState, Budget, Category, Debt, Goal, Profile, Transaction, Wallet } from '../types'
import { createDefaults } from '../data/defaults'
import { MemoryRepository } from './memoryRepository'

interface Meta { key: string; value: unknown }

export class SpocketDB extends Dexie {
  wallets!: Table<Wallet, string>
  categories!: Table<Category, string>
  transactions!: Table<Transaction, string>
  budgets!: Table<Budget, string>
  goals!: Table<Goal, string>
  debts!: Table<Debt, string>
  meta!: Table<Meta, string>

  constructor(name = 'spocket') {
    super(name)
    this.version(1).stores({
      wallets: 'id',
      categories: 'id',
      transactions: 'id, date, walletId, categoryId, goalId',
      budgets: 'id',
      goals: 'id',
      meta: 'key',
    })
    // v2: tabel hutang piutang (data lama tidak berubah).
    this.version(2).stores({
      wallets: 'id',
      categories: 'id',
      transactions: 'id, date, walletId, categoryId, goalId, debtId',
      budgets: 'id',
      goals: 'id',
      debts: 'id',
      meta: 'key',
    })
  }
}

function diffById<T extends { id: string }>(prev: T[], next: T[]): { puts: T[]; deletes: string[] } {
  if (prev === next) return { puts: [], deletes: [] }
  const before = new Map(prev.map((x) => [x.id, x]))
  const puts = next.filter((x) => before.get(x.id) !== x)
  const keep = new Set(next.map((x) => x.id))
  const deletes = prev.filter((x) => !keep.has(x.id)).map((x) => x.id)
  return { puts, deletes }
}

/**
 * Penyimpanan permanen di perangkat (IndexedDB). State tetap dibaca sinkron dari memori;
 * setiap perubahan ditulis ke IndexedDB secara berurutan (hanya bagian yang berubah).
 * Jika IndexedDB tidak tersedia, otomatis jatuh ke mode memori dan pengguna diberi tahu.
 */
export class LocalRepository extends MemoryRepository {
  private queue: Promise<void> = Promise.resolve()

  constructor(private db: SpocketDB = new SpocketDB()) {
    super(() => createDefaults())
  }

  async init(): Promise<void> {
    try {
      await this.db.open()
      const initialized = await this.db.meta.get('initialized')
      if (!initialized) {
        const d = createDefaults()
        await this.writeAll(d)
        await this.db.meta.put({ key: 'initialized', value: true })
        this.setLoaded(d)
      } else {
        const [wallets, categories, transactions, budgets, goals, debts, profile] = await Promise.all([
          this.db.wallets.toArray(), this.db.categories.toArray(), this.db.transactions.toArray(),
          this.db.budgets.toArray(), this.db.goals.toArray(), this.db.debts.toArray(), this.db.meta.get('profile'),
        ])
        transactions.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1))
        this.setLoaded({ wallets, categories, transactions, budgets, goals, debts, profile: (profile?.value as Profile | undefined) ?? createDefaults().profile })
      }
      this.mode = 'local'
      void navigator.storage?.persist?.().catch(() => undefined)
    } catch (e) {
      console.error('IndexedDB tidak tersedia, memakai mode memori:', e)
      this.mode = 'memory'
      this.setLoaded(createDefaults())
      this.emitError('Penyimpanan di perangkat tidak tersedia. Data hanya tersimpan sementara; unduh backup secara berkala.')
    }
  }

  /** Menunggu semua penulisan yang sedang antre selesai (dipakai tes dan sebelum menutup). */
  flush(): Promise<void> {
    return this.queue
  }

  private async writeAll(d: Omit<AppState, 'status'>) {
    await this.db.transaction('rw', [this.db.wallets, this.db.categories, this.db.transactions, this.db.budgets, this.db.goals, this.db.debts, this.db.meta], async () => {
      await Promise.all([this.db.wallets.clear(), this.db.categories.clear(), this.db.transactions.clear(), this.db.budgets.clear(), this.db.goals.clear(), this.db.debts.clear()])
      await Promise.all([
        this.db.wallets.bulkPut(d.wallets), this.db.categories.bulkPut(d.categories), this.db.transactions.bulkPut(d.transactions),
        this.db.budgets.bulkPut(d.budgets), this.db.goals.bulkPut(d.goals), this.db.debts.bulkPut(d.debts), this.db.meta.put({ key: 'profile', value: d.profile }),
      ])
    })
  }

  protected override onCommit(prev: AppState, next: AppState): void {
    if (this.mode !== 'local') return
    const w = diffById(prev.wallets, next.wallets)
    const c = diffById(prev.categories, next.categories)
    const t = diffById(prev.transactions, next.transactions)
    const b = diffById(prev.budgets, next.budgets)
    const g = diffById(prev.goals, next.goals)
    const dt = diffById(prev.debts, next.debts)
    const profileChanged = prev.profile !== next.profile
    const nothing = [w, c, t, b, g, dt].every((x) => !x.puts.length && !x.deletes.length) && !profileChanged
    if (nothing) return

    this.queue = this.queue
      .then(() =>
        this.db.transaction('rw', [this.db.wallets, this.db.categories, this.db.transactions, this.db.budgets, this.db.goals, this.db.debts, this.db.meta], async () => {
          const apply = async <T extends { id: string }>(table: Table<T, string>, d: { puts: T[]; deletes: string[] }) => {
            if (d.deletes.length) await table.bulkDelete(d.deletes)
            if (d.puts.length) await table.bulkPut(d.puts)
          }
          await apply(this.db.wallets, w)
          await apply(this.db.categories, c)
          await apply(this.db.transactions, t)
          await apply(this.db.budgets, b)
          await apply(this.db.goals, g)
          await apply(this.db.debts, dt)
          if (profileChanged) await this.db.meta.put({ key: 'profile', value: next.profile })
        }),
      )
      .catch((e) => {
        console.error('Gagal menyimpan ke IndexedDB:', e)
        this.emitError('Gagal menyimpan ke penyimpanan perangkat. Unduh backup agar data tidak hilang.')
      })
  }
}
