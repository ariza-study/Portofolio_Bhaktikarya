# Progress Pengerjaan Admin

Terakhir diperbarui: 2026-11-30

Dokumen ini merangkum apa yang sudah dikerjakan dan apa yang belum. Backlog
lama tetap tersimpan di [`BACKLOG.md`](BACKLOG.md); dokumen ini adalah ringkasan
status terkini per fase.

Legenda:

- `[x]` sudah dikerjakan di branch (belum tentu sudah merge ke `main`).
- `[ ]` belum dikerjakan atau masih menunggu deploy/verifikasi.

## Ringkasan status

| Fase | Status kode | Branch / PR | Catatan |
| --- | --- | --- | --- |
| Fase 1 - Kasir, pembayaran, aksesibilitas | Selesai di branch | `feature/admin-fase1` / PR #1 | Menunggu merge dan deploy backend |
| Fase 2 - Mobile, filter, aksi massal | Selesai di branch | `feature/admin-fase2` / PR #2 | Stacked di atas PR #1 |
| Fase 3 - Stok opname, keamanan, laporan | Belum mulai | - | Rencana ada di bawah |
| Backlog teknis | Sebagian | - | Lihat daftar di bawah |

PR #1: <https://github.com/ariza-study/Portofolio_Bhaktikarya/pull/1>  
PR #2: <https://github.com/ariza-study/Portofolio_Bhaktikarya/pull/2>

## Fase 1 - Kasir, pembayaran, dan aksesibilitas

Selesai di `feature/admin-fase1`:

- [x] Memulihkan halaman **Kasir (POS)**: section, menu, keranjang, data pembeli,
      metode Tunai/QRIS/Transfer, pilihan bank, dan hasil nota.
- [x] Pelanggan kasir tanpa nomor HP memakai satu data walk-in (default
      "Pelanggan Umum", nama sama dipakai ulang) dan tidak diberi poin.
- [x] Pemetaan pembayaran: hanya `cod`, `qris`, dan `transfer` yang disimpan.
      Transfer bank dan e-wallet masuk `transfer`, detail provider disimpan di
      `metode_asal`, `bank_pilihan`, `ewallet_pilihan`. QR hanya untuk QRIS.
- [x] Skema Spreadsheet baru (aditif), `ENGINE_VERSION` 5, dan cache v5.
- [x] Paritas mode demo pada `js/mock-checkout.js`.
- [x] Perbaikan cepat admin: font dimuat, badge sidebar stok/alert, hash view
      bertahan, fetch `stok_live` ganda dihapus, konfirmasi "Tiba di Lokasi",
      batas 5 percobaan PIN/30 detik.
- [x] `?demo=1` tetap memaksa mode demo walau `API_URL` terisi.
- [x] Aksesibilitas dasar: skip link, `scope`/caption tabel, `aria-current`,
      keyboard tab voucher, `role="alert"` login, `:focus-visible`, focus trap
      dan pemulihan fokus modal.
- [x] Dokumentasi `docs/API.md` dan README.

Belum selesai:

- [ ] Merge PR #1 ke `main`.
- [ ] Jalankan `migrate()` di editor Apps Script lalu deploy versi baru Web App.
- [ ] Letakkan file `daftar-harga.html` dari pemilik di root repo. Tautan admin
      sudah ada; `js/daftar-harga.js` membutuhkan id `priceListBody`,
      `priceListEmpty`, `priceListCount`, `priceUpdated`, `priceShipping`,
      `priceAddress`, `priceAddressPrint`, `priceCategory`, `priceSearch`,
      `priceLoading`, `priceTableWrap`, `data-font`, `data-print`,
      `data-share-wa`.
- [ ] Uji live end-to-end: checkout 4 metode, ubah status, voucher, bon,
      ringkasan, backup.
- [ ] Review manual nota lama yang terlanjur tersimpan sebagai `qris`. Tidak
      ada backfill otomatis.

## Fase 2 - Mobile, filter, dan aksi massal

Selesai di `feature/admin-fase2`:

- [x] Dashboard dengan rentang Hari ini / 7 hari / 30 hari.
- [x] Drill-down dari kartu dashboard ke pesanan, antrean, dan stok kritis.
- [x] Filter pesanan: status, pembayaran (belum/sudah dibayar, COD, QRIS,
      transfer), dan rentang tanggal.
- [x] Opsi status **Perlu diproses** dan reset filter.
- [x] Aksi massal status dengan konfirmasi; hanya memproses pesanan satu langkah
      sebelum status tujuan.
- [x] Cetak **pick-list** untuk gudang (pesanan terpilih atau hasil filter).
- [x] Bar navigasi bawah di HP: Dashboard, Pesanan, Kasir, Stok, Lainnya.
- [x] Daftar pesanan dan stok live menjadi kartu di HP; tabel admin lain
      berubah menjadi kartu berlabel di layar sempit.
- [x] Indikator "Memuat data terbaru" saat pengambilan data.
- [x] Perbaikan elemen header mode/sync yang sebelumnya tertutup kelas `hidden`.
- [x] Dokumentasi `PANDUAN-OWNER.md` dan README.

Belum selesai:

- [ ] Merge PR #2 setelah PR #1 (PR #2 otomatis diarahkan ke `main`).
- [ ] Uji di HP asli, termasuk skala huruf 100%/125%/150%.
- [ ] Uji cetak pick-list ke printer sungguhan.
- [ ] Uji aksi massal pada data live dengan jumlah pesanan lebih banyak.

## Fase 3 - Stok, keamanan, dan laporan

Belum mulai:

- [ ] Stok opname: hitung fisik, catat selisih ke `stok_log`.
- [ ] Restok cepat dengan harga beli.
- [ ] Pengaturan: tombol ambil lokasi GPS, simulasi ongkir, peringatan
      perubahan belum disimpan, pengelompokan tab.
- [ ] Keamanan admin: token sesi dari server, endpoint admin POST-only,
      rate limit/lockout di server, pemisahan peran pemilik dan kasir.
- [ ] Laporan penjualan per periode, kategori, dan pelanggan; ekspor CSV.
- [ ] Restore cadangan dari aplikasi.
- [ ] QRIS nyata dengan webhook, rekonsiliasi status, dan bukti bayar.
- [ ] Notifikasi otomatis WhatsApp/email untuk status pesanan dan alert stok.
- [ ] Cetak struk/label dan integrasi kurir.
- [ ] PWA/offline queue.
- [ ] Unggah foto produk ke Google Drive.
- [ ] Integrasi halaman daftar harga.
- [ ] Multi-toko dan transfer stok.

## Backlog teknis

- [ ] Pecah `js/admin.js` (kini sekitar 2.900 baris) per domain.
- [ ] Pecah `apps-script/Code.gs` bila ukuran mulai menyulitkan.
- [ ] CSP dan SRI untuk CDN Tailwind.
- [ ] Test otomatis/CI untuk alur admin (Playwright).
- [ ] Audit aksesibilitas lanjutan (kontras, pembaca layar).
- [ ] Hapus `js/app.js` lama bila dipastikan tidak dipakai.
- [ ] Backfill/verifikasi nota lama untuk metode pembayaran.

## Urutan eksekusi berikutnya

1. Merge PR #1.
2. Jalankan `migrate()` dan deploy Web App versi baru.
3. Merge PR #2.
4. Uji live dan uji perangkat: pembayaran, kasir, pick-list, HP asli.
5. Mulai Fase 3 dengan stok opname dan penguatan autentikasi admin.