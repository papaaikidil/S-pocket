# S-pocket

Aplikasi keuangan pribadi berbasis PWA. **Status: UI selesai dan data tersimpan permanen di perangkat (IndexedDB). Belum ada backup Google Drive, lisensi, atau mode offline penuh.**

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

## Yang BELUM ada (jangan dianggap selesai)
- Data hanya ada di perangkat itu: menghapus data browser atau ganti HP menghilangkannya. Backup JSON manual tersedia sampai backup Drive jadi.
- Backup/sinkronisasi Google Drive, login Google, OCR struk (tombol Scan Struk baru memilih foto), sistem lisensi.
- Service worker / mode offline penuh (hanya manifest PWA yang tersedia).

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

## Menjalankan
```bash
npm install
npm run dev        # pengembangan
npm test           # unit test logika keuangan dan repository
npm run build      # type-check + build produksi
```
Tidak ada secret atau variabel lingkungan yang dibutuhkan pada tahap ini.

## Langkah berikutnya
Backup Google Drive (appdata) dengan sinkron otomatis saat online, service worker untuk offline penuh, lalu lisensi.
