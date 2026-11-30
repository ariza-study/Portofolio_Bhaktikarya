# Asumsi dan Batasan

Dokumen ini mencatat asumsi yang dipakai saat membangun Sprint 10–12. Tujuannya
agar pemilik toko, pengembang, dan penguji memiliki pemahaman yang sama. Bila
asumsi berubah, ubah `assets/js/rules.js` dan `apps-script/Code.gs` bersamaan,
lalu jalankan ulang test.

## 1. Bentuk aplikasi

- Aplikasi adalah situs statis tanpa build tool, framework, atau bundler.
  Semua JavaScript memakai IIFE dan global `window.WGK`.
- `assets/js/rules.js` adalah sumber aturan bisnis untuk frontend dan unit test.
  `apps-script/Code.gs` adalah salinan aturan yang berjalan di server. Keduanya
  harus menghasilkan angka yang sama.
- Mode demo berjalan tanpa server dan menyimpan data di `localStorage`.
  Mode live memakai Google Apps Script Web App.
- Perpindahan mode hanya melalui `API_URL` di `assets/js/config.js`:
  kosong = demo, terisi = live. Tidak ada logika bisnis terpisah per mode.
- Data demo adalah data contoh. Reset demo menghapus data demo di browser dan
  mengembalikan data awal. Reset tidak pernah menyentuh spreadsheet live.

## 2. Uang, pembulatan, dan kepercayaan data

- Semua nominal disimpan sebagai rupiah bulat. Pembulatan memakai `Math.round`.
- Diskon persen dihitung dari subtotal setelah harga promo per baris.
- Poin memakai pembulatan ke bawah: `floor(nilai / poin_per_rupiah)`.
- Frontend hanya menampilkan perkiraan. Server selalu menghitung ulang harga,
  diskon, ongkir, voucher, kode promo, total, stok, dan poin.
- Total atau harga yang dikirim klien diabaikan. Klien hanya boleh mengirim
  produk, jumlah, data penerima, metode kirim/bayar, lokasi, voucher, kode promo,
  dan `request_id`.
- `request_id` dibuat sekali per percobaan checkout. Bila dikirim ulang, server
  mengembalikan pesanan yang sudah ada tanpa memotong stok atau poin lagi.
- Klik ganda pada tombol checkout tidak membuat pesanan kedua.

## 3. Stok

- Stok tersedia adalah `produk.stok`. Stok tidak boleh negatif.
- Setiap perubahan stok menulis `stok_log` (masuk/keluar, stok sebelum/sesudah).
- `stok_harian` menyimpan `stok_awal_hari`, `masuk_hari`, `keluar_hari`, dan
  `sisa` per produk per tanggal. Rekonsiliasi: awal + masuk − keluar = sisa.
- Checkout memakai `LockService` di server, sehingga dua pembeli yang
  memperebutkan stok terakhir hanya menghasilkan satu pesanan berhasil.
- Stok dikurangi saat pesanan dibuat. Pembatalan dan pengembalian mengembalikan
  stok satu kali saja (`stock_restored`).
- Ambang stok kritis default 10 unit (`low_stock`), dapat diubah pemilik.
- `GET ?action=stok_live` mengembalikan ringkasan per produk, `versi`, dan
  `diperbarui_pada`. Bila `since` diisi, server hanya mengirim perubahan setelah
  waktu tersebut.
- Frontend memantau stok setiap 7 detik, hanya saat tab terlihat. Saat tab
  disembunyikan polling berhenti. Bila gagal, jeda diperbesar sampai 60 detik.
  Tersedia tombol segarkan manual.
- CacheService menyimpan bootstrap, stok, dan data admin sebentar. Setiap
  penulisan stok memanggil `bumpStockMeta()`, `rebuildTodayDaily()`, dan
  `invalidateStockCache()`, jadi pembacaan berikutnya tidak memakai cache lama.

## 4. Promo, harga reseller, dan kode promo

- Promo produk memiliki tipe `persen` atau `nominal`, memiliki masa mulai dan
  selesai, serta dapat dihentikan tanpa dihapus.
- Harga promo dihitung dari harga normal `produk.harga`, bukan dari harga yang
  sudah didiskon.
- Pelanggan bertipe `warung` (reseller) mendapat harga terendah antara
  `harga_reseller` dan harga promo yang sedang aktif. Promo dan harga reseller
  tidak dijumlahkan.
- Diskon promo per baris disimpan di `pesanan_detail.diskon_promo`; selisih
  harga reseller dicatat terpisah di `pesanan.diskon_reseller`.
- Satu pesanan boleh memakai satu voucher dan satu kode promo umum. Voucher
  tidak dapat digabung dengan voucher lain.
- Kode promo umum tetap dipertahankan. Kuota kode promo tidak dikembalikan saat
  pesanan dibatalkan (mengikuti perilaku kode promo pada prototipe).
- Diskon tidak boleh membuat subtotal negatif.

## 5. Voucher dan poin

- Voucher katalog ditukar dengan poin. Setelah ditukar, voucher menjadi milik
  satu pelanggan dan hanya dapat dipakai satu kali.
- Penukaran voucher memakai `LockService`, memeriksa saldo poin, status voucher,
  masa berlaku, dan minimum belanja. Saldo tidak boleh minus.
- Voucher hanya berlaku untuk pelanggan pemiliknya, tidak dapat ditumpuk, dan
  tidak dapat dipakai bila sudah `terpakai` atau kedaluwarsa.
- Poin diberikan saat status pesanan menjadi **Tiba di Lokasi**. Pesanan kasir
  langsung dibuat pada status ini sehingga poin langsung diberikan.
- Dasar poin adalah nilai barang: `total_bayar − ongkir`. Voucher dan kode promo
  ikut mengurangi dasar poin karena keduanya mengurangi nilai barang.
- Pembatalan atau pengembalian membalik poin yang sudah diberikan, menulis
  `poin_log`, mengembalikan stok, dan mengembalikan voucher ke `tersedia`.
- Poin yang belum diberikan tidak dibalik. Pembalikan hanya terjadi satu kali.
- Riwayat poin dapat dilihat pelanggan di halaman **Poin Saya**.

## 6. Ongkir dan jarak

- Titik toko default: `-6.4025, 106.8640` (Cilangkap, Tapos, Depok).
- Jarak garis lurus memakai Haversine. Jarak jalan = jarak garis ×
  `faktor_jalan` (default 1,3), dibulatkan dua desimal.
- Bila GPS tidak tersedia, sistem memakai zona kelurahan (`zona_ongkir`).
  Bila zona juga tidak ada, pesanan antar ditolak dengan kode `LOKASI_KOSONG`.
- Gratis ongkir hanya bila **jarak ≤ 2 km** dan **subtotal setelah promo ≥
  Rp100.000**.
- Di dalam radius tetapi belum memenuhi minimum: ongkir `tarif_dalam_radius`
  (default Rp8.000), dan sisa belanja ditampilkan.
- Di luar radius: tarif zona bila ada. Bila tidak ada zona:
  `tarif_dalam_radius + ceil(jarak − radius) × tarif_per_km`
  (default Rp8.000 + Rp4.000 per km).
- Di atas `maks_jarak_antar_km` (default 5 km), pesanan antar ditolak dengan
  kode `DI_LUAR_AREA`. Pelanggan ditawari **Ambil di Toko**.
- Ambil di toko selalu Rp0 ongkir.
- Subtotal yang dipakai untuk ongkir adalah subtotal setelah promo produk,
  sebelum voucher dan kode promo.
- Contoh batas yang diuji: 2,0 km gratis (dengan belanja cukup), 2,01 km tidak
  gratis, minimum pas gratis, minimum − Rp1 kena tarif dalam radius.
- Perhitungan ongkir membutuhkan HTTPS atau `localhost` agar browser mengizinkan
  geolocation. Tanpa izin lokasi, pelanggan memilih kelurahan.

## 7. Pesanan dan toko buka/tutup

- Status normal: `Diterima → Dikemas → Dalam Kurir → Tiba di Lokasi`.
  Status dapat dimajukan, tetapi tidak dapat dimundurkan.
- Status batal: `Dibatalkan` dan `Dikembalikan`. Status batal hanya dapat
  dilakukan dari status normal, dan pesanan batal tidak dapat diaktifkan lagi.
- Pesanan yang sudah `Tiba di Lokasi` tetap dapat dibatalkan/dikembalikan.
  Dampaknya adalah pengembalian stok, pembalikan poin, dan pengembalian voucher.
- Saat toko tutup, pelanggan melihat peringatan dan tetap boleh memesan.
  Pesanan ditandai `toko_tutup` dan `toko_pesan` untuk diproses saat toko buka.
- Jam buka/tutup default 07.30–18.00, zona waktu `Asia/Jakarta`.
- QRIS masih simulasi (`QRIS.SIMULASI|...`). Tidak ada payment gateway, webhook,
  atau verifikasi pembayaran otomatis. Status pembayaran hanya informasi.
- Nota dibuat berurutan berdasarkan tanggal dan data pesanan.

## 8. Pencarian dan rutinitas

- Pencarian produk menggabungkan nama, kategori, alias, dan ID. Teks
  dinormalisasi (huruf kecil, tanda baca diabaikan), sehingga salah ketik ringan
  dan singkatan umum tetap menemukan produk.
- Alias produk diisi pemilik di katalog. Contoh: `beras`, `brs`, `sembako`.
- Rutinitas belanja disimpan per nomor WhatsApp dan berisi daftar produk serta
  jumlah. Rutinitas hanya membantu mengisi keranjang; harga dan stok tetap
  dihitung ulang.
- Alert stok menyimpan nama, nomor WhatsApp, dan produk yang ditunggu. Status
  berubah menjadi `tersedia` saat stok masuk. Notifikasi ke pelanggan masih
  berupa tautan WhatsApp yang dibuka pemilik; tidak ada bot WhatsApp otomatis.

## 9. Data, cadangan, dan ringkasan

- Spreadsheet adalah database. `migrate()` membuat/memperbaiki semua sheet,
  menambahkan header yang hilang, dan hanya mengisi data awal bila sheet kosong.
  Fungsi ini idempoten dan aman dijalankan berulang.
- `migrate()` harus dijalankan sekali setelah deploy. Bila sheet belum lengkap,
  API menolak permintaan dengan pesan yang meminta `migrate()` dijalankan.
- Cadangan adalah salinan spreadsheet di Google Drive melalui `makeCopy`.
  Pemilik menekan tombol cadangan; waktu cadangan terakhir disimpan di
  `meta.backup_terakhir` dan `backup_log`.
- Ringkasan harian berisi omset, jumlah pesanan, produk terlaris, dan daftar
  restok. Pemilik dapat menyalin/mengirimnya lewat WhatsApp.
- Email ringkasan bersifat opsional. Isi `OWNER_EMAIL` di `Code.gs` atau Script
  Property `OWNER_EMAIL`. Pemicu harian dipasang dari menu spreadsheet pada
  pukul 21.00 dan mengirim satu email per hari.
- Zona waktu server dan format tanggal mengikuti `Asia/Jakarta`. Data tanggal
  disimpan sebagai ISO string dan dikelompokkan dengan kunci `yyyy-MM-dd`.

## 10. Keamanan

- PIN konsol (`ADMIN_PIN`, default `1234`) hanya Gerbang UI, bukan autentikasi.
- `ADMIN_KEY` (default `WGK-ADMIN-2026`) dikirim dari browser dan dapat dibaca
  pengguna situs statis. Ini bukan pengaman produksi.
- Untuk produksi, gunakan Google OAuth / akses terbatas, ganti PIN dan
  `ADMIN_KEY`, dan batasi siapa yang dapat membuka Web App.
- Jangan menaruh data pribadi sensitif di spreadsheet yang dapat diakses publik.
- Semua aksi admin memeriksa `ADMIN_KEY` di server, tetapi kunci yang sama
  terlihat di kode frontend. Ini adalah kompromi prototipe yang didokumentasikan.

## 11. Tampilan dan aksesibilitas

- Sasaran pengguna: pemilik toko berusia 30–50 tahun yang tidak teknis.
- Teks dasar 16–18 px, kontrol minimal 48 px, kontras tinggi, label ikon + teks,
  bahasa Indonesia sehari-hari.
- Maksimal tiga langkah utama memesan: pilih barang → isi pengiriman → periksa
  dan buat pesanan.
- Navigasi bawah maksimal lima item: Beranda, Promo, Keranjang, Pesanan, Akun.
- Pilihan huruf 100%, 125%, 150% disimpan di perangkat dan memakai `rem`, bukan
  `zoom`, agar tata letak tidak terpotong.
- Aksi merusak (hapus produk, hentikan promo, batalkan pesanan, reset demo)
  meminta konfirmasi.
- Pesan gagal memakai bahasa manusia dan menyediakan **Coba Lagi**.
- Indikator offline berwarna merah dan data terakhir tetap ditampilkan.
- Halaman diuji pada lebar 360 px dengan huruf 150%.

## 12. Hal yang belum dikerjakan / ditunda

- Verifikasi end-to-end ke URL `/exec` yang sudah dideploy belum dilakukan karena
  URL live belum tersedia saat pengembangan. Semua alur demo dan unit test lulus.
- Payment gateway QRIS nyata, webhook pembayaran, dan rekonsiliasi bank.
- Bot/API WhatsApp otomatis. Saat ini hanya tautan `wa.me` dengan pesan terisi.
- Push notification, service worker, dan mode offline penuh.
- Unggah foto produk dari perangkat. Produk memakai URL gambar.
- Peran multi-pengguna (kasir, admin, pemilik) dan audit per pengguna.
- Beberapa toko/cabang dalam satu aplikasi.
- Sinkronisasi dua arah dengan marketplace atau aplikasi kasir lain.
- Restorasi otomatis dari file cadangan (masih manual dari Google Drive).
- Cetak label pengiriman dan integrasi kurir.
- Enkripsi data pelanggan di spreadsheet.

## 13. Cara menguji asumsi

```powershell
node --test tests\rules.test.js tests\mock-flow.test.js
node --check assets\js\rules.js
Get-Content -Raw apps-script\Code.gs | node --check --input-type=commonjs
```

Test aturan mencakup batas ongkir 2,0/2,01 km, minimum belanja, dan minimum −
Rp1. Test alur demo mencakup stok live, idempoten checkout, balapan stok
terakhir, harga promo dihitung server, voucher sekali pakai, pembalikan poin,
harga reseller, dan alert stok.

Untuk uji manual live: isi `API_URL`, buka `index.html`, lakukan pesanan, lalu
periksa sheet `pesanan`, `pesanan_detail`, `stok_log`, `stok_harian`, `poin_log`,
dan `voucher_pelanggan`.
