# Server lisensi S-pocket

Worker kecil di Cloudflare + database D1 (gratis). Hanya menyimpan: kode lisensi, paket, masa berlaku, ID dan nama perangkat. **Tidak ada data keuangan pembeli.**

## Cara kerja
1. Penjual membuat kode (`SPK-XXXX-XXXX-XXXX`) lewat API admin, lalu mengirimnya ke pembeli.
2. Pembeli memasukkan kode di aplikasi. Server mengikat kode ke satu perangkat dan menerbitkan **tiket bertanda tangan** (ECDSA P-256) berlaku 7 hari.
3. Aplikasi memeriksa tanda tangan tiket **tanpa internet**, dan memperbarui tiket diam-diam saat online. Tanpa internet lebih dari 7 hari, aplikasi jadi baca-saja sampai online lagi.
4. Masa lisensi habis / dicabut / dipakai perangkat lain: data tetap bisa dilihat dan diunduh, tetapi tidak bisa diubah.

## Deploy (sekali saja, bisa dari HP lewat dashboard Cloudflare)
1. **Database**: Storage & Databases → D1 → Create database, nama `spocket-license`. Buka tab Console, tempel isi `schema.sql`, jalankan. Salin *Database ID* ke `database_id` di `wrangler.jsonc`, lalu commit.
2. **Worker**: Workers & Pages → Create → Import a repository → pilih repo ini. *Root directory* = `license-server`, *Build command* kosong, *Deploy command* = `npx wrangler deploy`.
3. **Token admin**: di Worker → Settings → Variables and Secrets → tambah secret `ADMIN_TOKEN` berisi kata sandi panjang buatan sendiri (jangan dikirim ke siapa pun).
4. Buka alamat worker (halaman admin), masuk dengan token, ketuk **Tampilkan** pada Kunci publik. Kunci tanda tangan dibuat otomatis oleh server dan disimpan di D1, tidak pernah keluar dari Cloudflare.
5. Isi `LICENSE_API` (alamat worker) dan `LICENSE_PUBLIC_KEY` (kunci publik) di `src/config.ts`, lalu push. Selama keduanya kosong, lisensi tidak diberlakukan.

Alternatif lewat terminal: `npx wrangler d1 create`, `d1 execute --file=schema.sql`, `secret put ADMIN_TOKEN`, `deploy`. Kunci privat juga boleh dipasang manual lewat secret `LICENSE_PRIVATE_JWK` (buat dengan `node scripts/gen-keys.mjs`).

## Login Gmail (lisensi terikat email)
Pembeli masuk dengan akun Google (scope `openid email`, tanpa izin Drive). Server memverifikasi email lewat Google, lalu mencari lisensi atas email itu.
- **Penjual**: di halaman admin isi kolom *Email Gmail pembeli* lalu Buat Kode; lisensi langsung terikat ke email itu. Kode biasa tetap bisa dibuat; pembeli memasukkannya sekali saat login dan kode itu terpasang ke emailnya.
- **Satu akun = satu perangkat aktif.** Login di HP baru memindahkan lisensi (jeda 1 jam); HP lama menjadi baca-saja.
- **Database lama**: jalankan sekali di Console D1: `ALTER TABLE licenses ADD COLUMN email TEXT;` lalu `CREATE INDEX IF NOT EXISTS idx_licenses_email ON licenses (email);`
- Aplikasi memberlakukan lisensi hanya bila `LICENSE_ENABLED` = true (`src/config.ts` atau `VITE_LICENSE_ENABLED=true`).

## API admin
Ada juga halaman admin siap pakai di alamat utama worker (`/`) untuk membuat, mencabut, dan memperpanjang kode dari HP. API-nya:

Semua memakai header `Authorization: Bearer <ADMIN_TOKEN>`.

| Metode & alamat | Fungsi |
|---|---|
| `POST /admin/licenses` `{plan, count, note}` | Buat kode. `plan`: `monthly` (30 hari), `yearly` (365 hari), `lifetime`. Masa berlaku dihitung sejak aktivasi pertama. |
| `GET /admin/licenses` | Daftar lisensi |
| `GET /admin/licenses/KODE` | Detail satu lisensi |
| `POST /admin/licenses/KODE/revoke` / `restore` | Cabut / pulihkan |
| `POST /admin/licenses/KODE/extend` `{days}` | Perpanjang |
| `POST /admin/licenses/KODE/reset-device` | Bebaskan dari perangkat (pembeli ganti HP tanpa bisa melepas sendiri) |

## API aplikasi
`POST /v1/login` (Google), `/v1/activate`, `/v1/refresh`, `/v1/transfer` (pindah perangkat, jeda 24 jam), `/v1/release`.

## Keamanan
- Kunci PRIVATE hanya ada di secret Cloudflare. Kunci PUBLIC di aplikasi hanya bisa memeriksa tanda tangan.
- Repo ini publik, jadi pemeriksaan di aplikasi bisa dibongkar oleh orang yang paham kode. Itu batas penegakan sisi-klien; pengaman yang sebenarnya adalah tiket yang hanya bisa diterbitkan server dan kode yang terikat satu perangkat.
- Tambahkan aturan Rate Limiting di dashboard Cloudflare untuk `/v1/*` agar kode tidak bisa ditebak beruntun.

## Login Google jangka panjang (backup tanpa jendela)

Worker ini juga menjadi perantara OAuth Google (`/oauth/exchange`, `/oauth/refresh`, `/oauth/revoke`).
Tidak ada token pengguna yang disimpan di server; refresh token hanya disimpan di perangkat pengguna.

1. Google Cloud → OAuth client S-pocket: **reset Client Secret** (jangan pernah menaruhnya di repo atau chat).
2. Cloudflare → Worker `s-pocket-license` → Settings → **Variables and Secrets** (bagian atas, bukan Build): tambah
   `GOOGLE_CLIENT_SECRET` bertipe **Secret**. (`GOOGLE_CLIENT_ID` sudah ada di `wrangler.jsonc`.)
3. Google Auth Platform → Audience: ubah status dari *Testing* ke **In production**
   (di status Testing, izin jangka panjang kedaluwarsa tiap 7 hari).
4. Cek `/health`: harus menampilkan `"oauthConfigured":true`.
5. Di aplikasi, ketuk **Masuk Ulang** satu kali agar izin jangka panjang tersimpan.
