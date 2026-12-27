export type Plan = 'monthly' | 'yearly' | 'lifetime'

export const PLAN_DAYS: Record<Plan, number | null> = { monthly: 30, yearly: 365, lifetime: null }

export interface LicenseRow {
  code: string
  plan: Plan
  status: 'active' | 'revoked'
  duration_days: number | null
  created_at: number
  activated_at: number | null
  expires_at: number | null
  device_id: string | null
  device_name: string | null
  last_seen: number | null
  last_transfer_at: number | null
  note: string | null
  /** Email Google pemilik lisensi (huruf kecil). Null = lisensi berbasis kode yang belum dipasangkan. */
  email: string | null
}

/** Penyimpanan lisensi. Implementasi produksi memakai D1; tes memakai memori. */
export interface Store {
  get(code: string): Promise<LicenseRow | null>
  getByEmail(email: string): Promise<LicenseRow | null>
  insert(rows: LicenseRow[]): Promise<void>
  update(code: string, patch: Partial<Omit<LicenseRow, 'code'>>): Promise<void>
  list(limit: number): Promise<LicenseRow[]>
  getSetting(key: string): Promise<string | null>
  /** Menyimpan hanya bila belum ada (aman bila dua permintaan berlomba). */
  addSetting(key: string, value: string): Promise<void>
}

export interface Env {
  DB: D1Database
  /** Opsional: JWK privat ECDSA P-256. Bila kosong, server membuat dan menyimpan kunci sendiri di D1. */
  LICENSE_PRIVATE_JWK?: string
  /** Token admin (secret). */
  ADMIN_TOKEN: string
  /** Client ID OAuth Google (publik). */
  GOOGLE_CLIENT_ID?: string
  /** Client Secret OAuth Google (secret). Tanpa ini, login jangka panjang tidak aktif. */
  GOOGLE_CLIENT_SECRET?: string
  /** Daftar origin yang diizinkan, dipisah koma. */
  ALLOWED_ORIGINS?: string
}

/** Tiket yang ditandatangani server dan diperiksa aplikasi tanpa internet. Semua waktu dalam ms epoch. */
export interface TicketPayload {
  v: 1
  code: string
  deviceId: string
  plan: Plan
  /** Akhir masa lisensi, null = seumur hidup. */
  exp: number | null
  /** Waktu tiket diterbitkan. */
  iat: number
  /** Tiket dianggap kedaluwarsa setelah ini (masa tenggang offline). */
  until: number
}

// Tipe minimal D1 agar tidak butuh paket tambahan.
export interface D1Database {
  prepare(sql: string): D1Statement
  batch(stmts: D1Statement[]): Promise<unknown[]>
}
export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T = unknown>(): Promise<T | null>
  all<T = unknown>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
