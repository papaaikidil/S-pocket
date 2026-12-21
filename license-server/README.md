# Server lisensi S-pocket

Worker kecil di Cloudflare + database D1 (gratis). Hanya menyimpan: kode lisensi, paket, masa berlaku, ID dan nama perangkat. **Tidak ada data keuangan pembeli.**

## Cara kerja
1. Penjual membuat kode (`SPK-XXXX-XXXX-XXXX`) lewat API admin, lalu mengirimnya ke pembeli.
2. Pembeli memasukkan kode di aplikasi. Server mengikat kode ke satu perangkat dan menerbitkan **tiket bertanda tangan** (ECDSA P-256) berlaku 7 hari.
3. Aplikasi memeriksa tanda tangan tiket **tanpa internet**, dan memperbarui tiket diam-diam saat online. Tanpa internet lebih dari 7 hari, aplikasi jadi baca-saja sampai online lagi.
4. Masa lisensi habis / dicabut / dipakai perangkat lain: data tetap bisa dilihat dan diunduh, tetapi tidak bisa diubah.

## Deploy (sekali saja)
```bash
cd license-server
npm i -D wrangler            # atau: npx wrangler ...
npx wrangler login
npx wrangler d1 create spocket-license        # salin database_id ke wrangler.jsonc
npx wrangler d1 execute spocket-license --remote --file=./schema.sql
node scripts/gen-keys.mjs                      # menghasilkan kunci PUBLIC dan PRIVATE
npx wrangler secret put LICENSE_PRIVATE_JWK    # tempel kunci PRIVATE
npx wrangler secret put ADMIN_TOKEN            # isi dengan kata sandi panjang acak buatan sendiri
npx wrangler deploy
```
Lalu isi `VITE_LICENSE_API` (alamat worker) dan `VITE_LICENSE_PUBLIC_KEY` (kunci PUBLIC) pada build aplikasi, atau tulis langsung sebagai nilai bawaan di `src/config.ts`. Selama keduanya kosong, aplikasi tidak memberlakukan lisensi.

## API admin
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
`POST /v1/activate`, `/v1/refresh`, `/v1/transfer` (pindah perangkat, jeda 24 jam), `/v1/release`.

## Keamanan
- Kunci PRIVATE hanya ada di secret Cloudflare. Kunci PUBLIC di aplikasi hanya bisa memeriksa tanda tangan.
- Repo ini publik, jadi pemeriksaan di aplikasi bisa dibongkar oleh orang yang paham kode. Itu batas penegakan sisi-klien; pengaman yang sebenarnya adalah tiket yang hanya bisa diterbitkan server dan kode yang terikat satu perangkat.
- Tambahkan aturan Rate Limiting di dashboard Cloudflare untuk `/v1/*` agar kode tidak bisa ditebak beruntun.
