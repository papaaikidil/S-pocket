import type { LicenseRow, Store } from './types'

/** Penyimpanan di memori, hanya untuk tes. */
export class MemoryStore implements Store {
  rows = new Map<string, LicenseRow>()
  async get(code: string) {
    const r = this.rows.get(code)
    return r ? { ...r } : null
  }
  async getByEmail(email: string) {
    const r = [...this.rows.values()].filter((x) => x.email === email).sort((a, b) => b.created_at - a.created_at)[0]
    return r ? { ...r } : null
  }
  async insert(rows: LicenseRow[]) {
    rows.forEach((r) => this.rows.set(r.code, { ...r }))
  }
  async update(code: string, patch: Partial<Omit<LicenseRow, 'code'>>) {
    const r = this.rows.get(code)
    if (r) this.rows.set(code, { ...r, ...patch })
  }
  async list(limit: number) {
    return [...this.rows.values()].sort((a, b) => b.created_at - a.created_at).slice(0, limit)
  }
  settings = new Map<string, string>()
  async getSetting(key: string) {
    return this.settings.get(key) ?? null
  }
  async addSetting(key: string, value: string) {
    if (!this.settings.has(key)) this.settings.set(key, value)
  }
}
