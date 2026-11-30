# Backlog dan Status

Terakhir diperbarui: 2026-11-30

Ringkasan progres terbaru per fase ada di [`PROGRESS.md`](PROGRESS.md).

Legenda status:

- **Selesai** — sudah diimplementasikan di mode demo dan backend live, diuji
  otomatis/manual sesuai catatan.
- **Selesai (demo)** — berfungsi di mode demo; verifikasi live menunggu deployment.
- **Ditunda** — belum dikerjakan pada Sprint 10–12.

## Ringkasan sprint

| Sprint | Fokus | Status |
| --- | --- | --- |
| 10 | Stok live, rekonsiliasi, panel pemilik, UX stok menipis | Selesai |
| 11A | Promo produk, harga efektif server, halaman Promo | Selesai |
| 11B | Poin, voucher, kode promo, halaman Poin Saya | Selesai |
| 11C | Ongkir berbasis jarak dan zona, ambil di toko | Selesai |
| 12.1 | Dashboard “Hari Ini” | Selesai |
| 12.2 | Pesan lewat WhatsApp | Selesai |
| 12.3 | Pencarian alias dan toleran salah ketik | Selesai |
| 12.4 | Rutinitas belanja dan pesan ulang | Selesai |
| 12.5 | Harga warung/reseller | Selesai |
| 12.6 | Bon dan pembayaran bon | Selesai |
| 12.7 | Alert restok | Selesai |
| 12.8 | Daftar harga cetak | Selesai |
| 12.9 | Sakelar buka/tutup toko | Selesai |
| 12.10 | Ringkasan harian WhatsApp/email | Selesai |
| 12.11 | Bantuan dan tur tiga langkah | Selesai |
| 12.12 | Cadangan spreadsheet dan waktu cadangan terakhir | Selesai |

## Sprint 10 — Stok live

- [x] `GET ?action=stok_live` dengan ringkasan per produk, `versi`,
  `diperbarui_pada`, `berubah`, dan aktivitas hari ini.
- [x] Dukungan `since` untuk pengambilan perubahan.
- [x] Invalidasi CacheService setiap stok berubah.
- [x] `stok_log` untuk setiap mutasi dan `stok_harian` untuk rekonsiliasi.
- [x] Panel **Stok Live** pemilik: stok, masuk, keluar, status, pencarian,
  filter, dan aktivitas.
- [x] Panel rekonsiliasi **Stok & Log** dengan kolom hitung ulang dan hasil.
- [x] UX pelanggan: label Habis/Menipis/Sisa, tombol kabari saat tersedia.
- [x] Polling 7 detik hanya saat tab terlihat, berhenti saat disembunyikan,
  backoff sampai 60 detik, dan tombol segarkan manual.
- [x] Indikator offline merah dan data terakhir tetap tampil.
- [x] Uji: stok 10 − 2 = 8 terlihat di semua tampilan tanpa reload.

## Sprint 11A — Promo

- [x] Sheet `promo` dan CRUD promo (`savePromo`, `stopPromo`, `deletePromo`).
- [x] Harga efektif dihitung server: promo persen/nominal, masa berlaku,
  harga reseller, dan harga terendah.
- [x] Halaman **Promo** dengan urutan diskon terbesar, badge, hitung mundur,
  filter kategori, dan keadaan kosong.
- [x] Strip promo di Beranda memakai data dan komponen yang sama.
- [x] Aksi massal **Atur Diskon** untuk banyak produk sekaligus.
- [x] Keranjang dan checkout memakai harga promo server, bukan total klien.
- [x] Uji: harga promo dihitung ulang dan total klien diabaikan.

## Sprint 11B — Poin dan voucher

- [x] Poin default 1 poin per Rp10.000, diberikan saat **Tiba di Lokasi**.
- [x] Pesanan kasir langsung mendapat poin.
- [x] Pembatalan/pengembalian membalik poin dan menulis `poin_log`.
- [x] `voucher_katalog`, `voucher_pelanggan`, penukaran dengan poin.
- [x] Penukaran atomik dengan `LockService`; voucher sekali pakai, milik satu
  pelanggan, tidak dapat ditumpuk, dan memiliki minimum belanja.
- [x] Voucher kembali `tersedia` saat pesanan dibatalkan/dikembalikan.
- [x] Halaman **Poin Saya**: saldo, progres voucher berikutnya, riwayat,
  katalog tukar, dan voucher milik.
- [x] Kode promo umum tetap berjalan dan dapat digabung dengan satu voucher.
- [x] Uji: tukar voucher, pakai, batalkan, stok/poin/voucher kembali.

## Sprint 11C — Ongkir jarak

- [x] Pengaturan `toko_lat`, `toko_lng`, `radius_gratis_km`,
  `min_belanja_gratis_ongkir`, `faktor_jalan`, `maks_jarak_antar_km`,
  `tarif_dalam_radius`, dan `tarif_per_km`.
- [x] Haversine + faktor jalan; fallback zona kelurahan; tolak tanpa lokasi.
- [x] Gratis hanya ≤2 km dan belanja ≥Rp100.000.
- [x] Tarif dalam radius, tarif zona, atau tarif dasar + per km.
- [x] Di atas 5 km: tolak antar, tawarkan ambil di toko (`DI_LUAR_AREA`).
- [x] Checkout menampilkan Subtotal, Diskon Promo, Voucher, Ongkir/Gratis, Total.
- [x] Pengaturan pemilik untuk koordinat, radius, minimum, faktor, batas, tarif,
  dan zona.
- [x] Uji batas 2,0 km, 2,01 km, minimum pas, minimum − Rp1.

## Sprint 12 — Operasional pemilik

- [x] **Hari Ini**: empat metrik (omset, pesanan, stok kritis, poin) dan tiga
  tombol aksi utama.
- [x] **Pesan lewat WhatsApp**: tautan pesanan, status, dan tindak lanjut.
- [x] **Pencarian** nama, kategori, alias, ID, dan toleran salah ketik ringan.
- [x] **Rutinitas belanja** tersimpan per pelanggan dan tombol pesan ulang.
- [x] **Harga warung/reseller** dan penandaan tipe pelanggan.
- [x] **Bon** dan **bon_bayar** dengan pembayaran sebagian.
- [x] **Alert stok** dan tindak lanjut WhatsApp saat barang masuk.
- [x] **Daftar harga** cetak/PDF dengan pencarian, filter kategori, harga promo,
  huruf besar, dan bagikan WhatsApp.
- [x] **Buka/tutup toko** dengan peringatan, pesanan tetap diterima.
- [x] **Ringkasan harian** untuk WhatsApp dan email opsional; pemicu 21.00.
- [x] **Bantuan** dan tur tiga langkah; tur pelanggan muncul sekali.
- [x] **Cadangan** `makeCopy` dan waktu cadangan terakhir.
- [x] Navigasi pemilik dikelompokkan; 13 tampilan; modal generik.
- [x] Responsif 360 px/150% untuk seluruh tampilan.
- [x] Uji: login, metrik, 13 tampilan, polling 6 detik, rekonsiliasi, daftar
  harga, tanpa error konsol.

## Backlog berikutnya

### Prioritas tinggi

- [ ] **Verifikasi live end-to-end** setelah `API_URL` `/exec` tersedia.
  Uji bootstrap, stok live, checkout, pembayaran, pembatalan, voucher, bon,
  ringkasan, dan cadangan pada spreadsheet nyata.
- [ ] **Autentikasi admin produksi.** Ganti PIN/`ADMIN_KEY` dengan Google OAuth
  atau Web App terbatas; pisahkan akses pemilik dan kasir.
- [ ] **Pembayaran QRIS nyata.** Integrasi penyedia pembayaran, webhook,
  rekonsiliasi status, dan bukti bayar.
- [ ] **Notifikasi otomatis.** WhatsApp Business API atau email transaksional
  untuk status pesanan dan alert stok.
- [ ] **Uji live dengan data pelanggan asli** dan pemeriksaan waktu respons
  Apps Script di jam sibuk.

### Prioritas sedang

- [ ] Unggah foto produk dari perangkat ke Drive.
- [ ] Cetak struk/label dan integrasi kurir.
- [ ] Mode offline/PWA dengan antrean pesanan.
- [ ] Restorasi cadangan dari aplikasi (saat ini manual dari Drive).
- [ ] Laporan penjualan per kategori, per pelanggan, dan per periode.
- [ ] Ekspor CSV/Sheets untuk akuntansi.
- [ ] Multi-toko/cabang dan transfer stok.
- [ ] Pengaturan promo otomatis berdasarkan stok atau tanggal.
- [ ] Kuota kode promo dikembalikan saat batal (keputusan produk belum final).

### Ide jangka panjang

- [ ] Aplikasi mobile native atau wrapper.
- [ ] Rekomendasi belanja berdasarkan rutinitas dan riwayat.
- [ ] Program loyalitas berjenjang.
- [ ] Prediksi restok dari penjualan historis.
- [ ] Integrasi marketplace dan aplikasi kasir lain.

## Teknis / kebersihan

- [ ] Hapus `assets/js/app.js` (file lama, tidak dipakai halaman mana pun).
  Dibiarkan sementara agar tidak menghapus pekerjaan yang mungkin masih dirujuk.
- [ ] Pecah `Code.gs` menjadi beberapa file `.gs` di Apps Script bila ukuran
  mulai menyulitkan (saat ini satu file agar mudah ditempel).
- [ ] Tambah test kontrak API live (bukan hanya demo) setelah URL tersedia.
- [ ] Tambah test otomatis untuk tampilan 360 px/150% di CI.
- [ ] Pertimbangkan CSP dan Subresource Integrity untuk CDN Tailwind.
- [ ] Audit aksesibilitas menyeluruh (kontras, fokus, pembaca layar).

## Catatan penerimaan

Semua kriteria Sprint 10–12 yang dapat diuji tanpa server live sudah lulus:
stok 10 − 2 tampil 8 tanpa reload, panel rekonsiliasi seimbang, indikator offline
merah, harga promo/voucher dihitung server, voucher atomik dan kembali saat
batal, batas jarak 2,0/2,01 km dan minimum/minimum − Rp1, checkout klik ganda
tidak duplikat, balapan stok terakhir satu pemenang, alur tiga langkah pada
360 px/150%, 22 test lulus, dan dokumen diperbarui.

Yang belum dapat ditutup: verifikasi terhadap Web App live dan seluruh hal di
bagian **Ditunda** pada `docs/ASUMSI.md`.
