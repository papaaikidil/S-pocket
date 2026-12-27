/** Client ID OAuth Google (bukan rahasia; memang terlihat di kode aplikasi web). Bisa ditimpa lewat VITE_GOOGLE_CLIENT_ID. */
export const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  '294647104669-q3fd8q8o971tt1kvufta2n0fki0r2u6p.apps.googleusercontent.com'

/** Hanya folder tersembunyi milik aplikasi di Drive pengguna; tidak bisa melihat berkas lain. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const BACKUP_FILE_NAME = 'spocket-backup.json'

/**
 * Server lisensi (lihat folder license-server). Keduanya kosong = lisensi tidak diberlakukan
 * (aplikasi berjalan bebas), sehingga versi yang sudah terpasang tidak terkunci sebelum server siap.
 * Kunci publik aman diletakkan di kode: hanya bisa memeriksa tanda tangan, tidak bisa membuatnya.
 */
export const LICENSE_API: string = (
  (import.meta.env.VITE_LICENSE_API as string | undefined) ?? 'https://s-pocket-license.muhammadwildanmaulana95.workers.dev'
).replace(/\/+$/, '')
export const LICENSE_PUBLIC_KEY: string =
  (import.meta.env.VITE_LICENSE_PUBLIC_KEY as string | undefined) ??
  '{"kty":"EC","crv":"P-256","x":"1O1DOwhqUHiHCgjcNYBqrsP7oMctJpYL5EJuQKwm6t0","y":"FxP85Fev6B2hJiRmGP3GAhxD8MGFWhCuzIQge8Uu0_A"}'

/**
 * Saklar lisensi. false = kunci lisensi dinonaktifkan sementara (semua pengguna bebas pakai).
 * Ubah ke true (atau set VITE_LICENSE_ENABLED=true saat build) untuk memberlakukan lisensi lagi.
 */
export const LICENSE_ENABLED: boolean = ((import.meta.env.VITE_LICENSE_ENABLED as string | undefined) ?? 'false') === 'true'

/** Perantara OAuth (login jangka panjang) memakai server yang sama dengan lisensi. */
export const OAUTH_API: string = LICENSE_API
