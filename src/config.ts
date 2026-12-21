/** Client ID OAuth Google (bukan rahasia; memang terlihat di kode aplikasi web). Bisa ditimpa lewat VITE_GOOGLE_CLIENT_ID. */
export const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  '294647104669-q3fd8q8o971tt1kvufta2n0fki0r2u6p.apps.googleusercontent.com'

/** Hanya folder tersembunyi milik aplikasi di Drive pengguna; tidak bisa melihat berkas lain. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const BACKUP_FILE_NAME = 'spocket-backup.json'
