import type { D1Database, LicenseRow, Store } from './types'

const COLUMNS = ['plan', 'status', 'duration_days', 'created_at', 'activated_at', 'expires_at', 'device_id', 'device_name', 'last_seen', 'last_transfer_at', 'note', 'email'] as const

export class D1Store implements Store {
  constructor(private db: D1Database) {}

  get(code: string) {
    return this.db.prepare('SELECT * FROM licenses WHERE code = ?').bind(code).first<LicenseRow>()
  }

  getByEmail(email: string) {
    return this.db.prepare('SELECT * FROM licenses WHERE email = ? ORDER BY created_at DESC LIMIT 1').bind(email).first<LicenseRow>()
  }

  async insert(rows: LicenseRow[]) {
    const stmts = rows.map((r) =>
      this.db
        .prepare(`INSERT INTO licenses (code, ${COLUMNS.join(', ')}) VALUES (?, ${COLUMNS.map(() => '?').join(', ')})`)
        .bind(r.code, ...COLUMNS.map((c) => r[c])),
    )
    await this.db.batch(stmts)
  }

  async update(code: string, patch: Partial<Omit<LicenseRow, 'code'>>) {
    const keys = Object.keys(patch).filter((k): k is (typeof COLUMNS)[number] => (COLUMNS as readonly string[]).includes(k))
    if (!keys.length) return
    const sql = `UPDATE licenses SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE code = ?`
    await this.db.prepare(sql).bind(...keys.map((k) => patch[k] ?? null), code).run()
  }

  async list(limit: number) {
    const r = await this.db.prepare('SELECT * FROM licenses ORDER BY created_at DESC LIMIT ?').bind(limit).all<LicenseRow>()
    return r.results
  }

  async getSetting(key: string) {
    const r = await this.db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>()
    return r?.value ?? null
  }

  async addSetting(key: string, value: string) {
    await this.db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind(key, value).run()
  }
}
