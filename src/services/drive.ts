import { BACKUP_FILE_NAME } from '../config'

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'

export class DriveError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
  /** Hanya 401 = token ditolak/kedaluwarsa. 403 berarti hal lain (API belum diaktifkan, izin kurang) dan harus tampil apa adanya. */
  get isAuth() {
    return this.status === 401
  }
}

export interface RemoteBackup {
  id: string
  modifiedTime: string
  size: number
}

type Fetch = typeof fetch

async function check(res: Response): Promise<Response> {
  if (res.ok) return res
  let detail = ''
  try {
    detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''
  } catch {
    /* abaikan */
  }
  const hint = res.status === 403 ? ' Pastikan Google Drive API sudah diaktifkan di proyek Google Cloud dan izin folder data aplikasi sudah dicentang saat login.' : ''
  throw new DriveError((detail || `Google Drive menolak permintaan (kode ${res.status}).`) + hint, res.status)
}

/** Klien Google Drive minimal untuk satu berkas backup di appDataFolder. */
export function createDriveApi(fetchFn: Fetch = (...a) => fetch(...a)) {
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

  async function find(token: string): Promise<RemoteBackup | null> {
    const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`)
    const url = `${API}/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime desc&pageSize=1&fields=files(id,modifiedTime,size)`
    const res = await check(await fetchFn(url, { headers: auth(token) }))
    const body = (await res.json()) as { files?: { id: string; modifiedTime: string; size?: string }[] }
    const f = body.files?.[0]
    return f ? { id: f.id, modifiedTime: f.modifiedTime, size: Number(f.size ?? 0) } : null
  }

  async function download(token: string, id: string): Promise<string> {
    const res = await check(await fetchFn(`${API}/files/${encodeURIComponent(id)}?alt=media`, { headers: auth(token) }))
    return res.text()
  }

  /** Membuat berkas baru, atau menimpa isi berkas yang ada (id tetap). */
  async function upload(token: string, json: string, existingId?: string): Promise<RemoteBackup> {
    const boundary = `spocket-${Math.random().toString(36).slice(2)}`
    const metadata = existingId ? {} : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' }
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`
    const url = existingId
      ? `${UPLOAD}/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id,modifiedTime,size`
      : `${UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime,size`
    const res = await check(
      await fetchFn(url, {
        method: existingId ? 'PATCH' : 'POST',
        headers: { ...auth(token), 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      }),
    )
    const f = (await res.json()) as { id: string; modifiedTime: string; size?: string }
    return { id: f.id, modifiedTime: f.modifiedTime, size: Number(f.size ?? 0) }
  }

  return { find, download, upload }
}

export type DriveApi = ReturnType<typeof createDriveApi>
