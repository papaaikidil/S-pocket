# S-pocket

Aplikasi keuangan pribadi berbasis PWA. **Status: UI selesai dan data tersimpan permanen di perangkat (IndexedDB). Backup otomatis ke Google Drive (belum diuji dengan login Google sungguhan) dan mode offline penuh (service worker). Belum ada lisensi.**

## Yang sudah berfungsi
- Data tersimpan di IndexedDB (Dexie) dan bertahan setelah aplikasi ditutup. Pengguna baru mulai dari data kosong; ada tombol Muat Data Contoh dan Hapus Semua Data di Pengaturan. Jika IndexedDB tidak tersedia, aplikasi memakai mode memori dan memberi tahu pengguna.
- Beranda, Transaksi, Laporan, Lainnya, plus Dompet, Kategori, Anggaran, Target Tabungan, Backup, Pengaturan, Profil.
- Tambah / ubah / hapus transaksi (pemasukan, pengeluaran, transfer) dengan validasi.
  Edit = reversal + entri baru; hapus = pembatalan yang bisa diurungkan. Riwayat tetap tersimpan.
- Transfer tidak dihitung sebagai pemasukan/pengeluaran. Nominal selalu bilangan bulat rupiah.
- Anggaran dengan status Aman / Hampir habis / Terlampaui, notifikasi dari anggaran nyata.
- Kontribusi target tabungan tercatat sebagai transfer (tidak ada pencatatan ganda).
- Backup manual: unduh dan pulihkan berkas JSON (divalidasi sebelum menimpa data).
- Tema terang/gelap/sistem, sembunyikan saldo, `prefers-reduced-motion`, responsif HP → desktop.

## Offline & instal
- Service worker (vite-plugin-pwa) menyimpan seluruh berkas aplikasi, jadi aplikasi terbuka dan berfungsi penuh tanpa internet setelah kunjungan pertama. Hanya build produksi (`npm run build && npm run preview`) yang memakai service worker.
- Versi baru tidak memuat ulang sendiri: muncul pesan "Versi baru tersedia" dan pengguna yang memilih kapan memuat ulang.
- Bisa dipasang ke layar utama (ikon PNG 192/512 dan maskable tersedia). Aplikasi harus dilayani lewat HTTPS (atau localhost).
- Service worker tidak menyentuh permintaan Google/Drive.

## Backup Google Drive
- Login Google (Identity Services, scope `drive.appdata` saja: folder tersembunyi milik aplikasi). Token hanya di memori.
- Backup otomatis beberapa detik setelah perubahan; perubahan saat offline ditandai dan dikirim begitu online.
- Data perangkat tidak pernah ditimpa otomatis. Jika Drive sudah berisi backup lain (perangkat baru, atau perangkat lain menulis lebih baru), pengguna memilih: pulihkan dari Drive atau timpa dengan data perangkat ini.
- Token Google habis tiap ±1 jam; aplikasi memperbaruinya diam-diam saat layar diketuk, atau meminta "Masuk Ulang".
- Client ID ada di `src/config.ts` (bukan rahasia; bisa ditimpa `VITE_GOOGLE_CLIENT_ID`). Tambahkan alamat hosting ke "Authorized JavaScript origins" di Google Cloud Console.
- Selama aplikasi OAuth berstatus Testing, hanya akun di daftar Test users yang bisa masuk.

## Yang BELUM ada (jangan dianggap selesai)
- Data hanya ada di perangkat itu: menghapus data browser atau ganti HP menghilangkannya. Backup JSON manual tersedia sampai backup Drive jadi.
- OCR struk (tombol Scan Struk baru memilih foto), sistem lisensi.

## Struktur
```
src/
  types/        tipe data
  lib/          logika murni: finance, dates, format, validation, backup (diuji)
  data/         data contoh (seed)
  services/     repository: memoryRepository (aturan bisnis), localRepository (IndexedDB)
  hooks/ context/ components/ pages/
docs/design/    acuan desain UI
```

## Hosting
**Utama: Cloudflare Pages** (domain di root, tanpa `VITE_BASE`). Build command `npm run build`, output `dist`, Node 22 (`.node-version`). Memakai Workers Static Assets (`wrangler.jsonc`, fallback SPA bawaan); deploy command `npx wrangler deploy`. `_headers` dipakai langsung.

### Alternatif: GitHub Pages
- `.github/workflows/deploy.yml` membangun dan menerbitkan ke GitHub Pages setiap push ke `main` (tes dijalankan dulu; jika gagal, tidak diterbitkan).
- Di repo: Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- Alamat: `https://<akun>.github.io/S-pocket/`. Pengaturan `VITE_BASE` otomatis; untuk hosting di root domain tidak perlu diisi.
- Daftarkan `https://<akun>.github.io` (tanpa path) di Authorized JavaScript origins Google Cloud.
- Catatan: berkas `_headers`/`_redirects` hanya dipakai Netlify/Cloudflare; GitHub Pages memakai `404.html` untuk alamat dalam.

## Menjalankan
```bash
npm install
npm run dev        # pengembangan
npm test           # unit test logika keuangan dan repository
npm run build      # type-check + build produksi
```
Tidak ada secret atau variabel lingkungan yang dibutuhkan pada tahap ini.

## Langkah berikutnya
Lisensi (bulanan/tahunan/seumur hidup) dengan server kecil dan aplikasi admin terpisah.


## Lisensi (penjualan)
Sistem lisensi ada di `license-server/` (Cloudflare Worker + D1). Aplikasi meminta kode sekali, lalu memeriksa tiket bertanda tangan tanpa internet (masa tenggang 7 hari). Panduan deploy dan API admin: `license-server/README.md`. Selama `VITE_LICENSE_API` dan `VITE_LICENSE_PUBLIC_KEY` kosong, lisensi tidak diberlakukan.

## Scan struk (OCR)

Tombol **Scan Struk** di form transaksi membaca foto struk langsung di HP dengan Tesseract.js (bahasa Indonesia),
tanpa mengirim foto ke server mana pun. Mesin OCR dan data bahasa (~13 MB) disalin ke `public/ocr` oleh
`scripts/copy-ocr.mjs` (otomatis saat `dev`/`build`/`test`), dimuat hanya saat fitur dipakai, lalu di-cache
service worker (`ocr-v1`). Hasil (nominal, tanggal, toko, kategori) hanyalah tebakan untuk diperiksa pengguna;
foto tidak disimpan.
