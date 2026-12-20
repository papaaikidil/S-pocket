# S-pocket

Aplikasi keuangan pribadi berbasis PWA. **Status: tahap UI (frontend) selesai; belum ada backend atau penyimpanan permanen.**

## Yang sudah berfungsi (interaktif, dengan data contoh)
- Beranda, Transaksi, Laporan, Lainnya, plus Dompet, Kategori, Anggaran, Target Tabungan, Backup, Pengaturan, Profil.
- Tambah / ubah / hapus transaksi (pemasukan, pengeluaran, transfer) dengan validasi.
  Edit = reversal + entri baru; hapus = pembatalan yang bisa diurungkan. Riwayat tetap tersimpan.
- Transfer tidak dihitung sebagai pemasukan/pengeluaran. Nominal selalu bilangan bulat rupiah.
- Anggaran dengan status Aman / Hampir habis / Terlampaui, notifikasi dari anggaran nyata.
- Kontribusi target tabungan tercatat sebagai transfer (tidak ada pencatatan ganda).
- Backup manual: unduh dan pulihkan berkas JSON (divalidasi sebelum menimpa data).
- Tema terang/gelap/sistem, sembunyikan saldo, `prefers-reduced-motion`, responsif HP → desktop.

## Yang BELUM ada (jangan dianggap selesai)
- Penyimpanan permanen: data masih **mock di memori** (hilang saat dimuat ulang). Lihat `src/services/repository.ts`.
- Backup/sinkronisasi Google Drive, login Google, OCR struk (tombol Scan Struk baru memilih foto), sistem lisensi.
- Service worker / mode offline penuh (hanya manifest PWA yang tersedia).

## Struktur
```
src/
  types/        tipe data
  lib/          logika murni: finance, dates, format, validation, backup (diuji)
  data/         data contoh (seed)
  services/     repository (satu-satunya pintu akses data)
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
Ganti `MockRepository` dengan penyimpanan lokal (IndexedDB/Dexie) di balik antarmuka `Repository` yang sama,
lalu backup Google Drive dan lisensi. UI tidak perlu diubah.
