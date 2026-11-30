# API dan Deployment

Dokumen ini menjelaskan kontrak antara frontend statis dan Google Apps Script
Web App, cara deploy, serta contoh permintaan. Backend ada di
`apps-script/Code.gs`; adapter frontend ada di `assets/js/api.js`.

## 1. Dua mode

| Mode | Syarat | Data |
| --- | --- | --- |
| Demo | `API_URL: ''` di `assets/js/config.js` | `localStorage` browser |
| Live | `API_URL: 'https://script.google.com/macros/s/.../exec'` | Google Spreadsheet |

Semua halaman memakai `window.API`. Pemanggilan mode demo diarahkan ke
`window.MockDB`; mode live memakai HTTP. Kontrak fungsi `API.*` sama di kedua
mode.

## 2. Deploy live

1. Buat Google Spreadsheet baru.
2. Buka **Extensions → Apps Script**.
3. Ganti isi `Code.gs` dengan `apps-script/Code.gs`, lalu simpan.
4. Jalankan fungsi `migrate()` satu kali dan setujui izin. Ini membuat semua
   sheet, header, data kategori/produk awal, pengaturan, zona, voucher, dan kode
   promo bila masih kosong.
5. **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (atau sesuai kebutuhan)
6. Salin URL yang berakhiran `/exec`.
7. Isi `API_URL` di `assets/js/config.js`.
8. Samakan `ADMIN_KEY` frontend dan backend. Backend dapat memakai Script
   Property `ADMIN_KEY` untuk menimpa nilai di `CONFIG`.
9. Buka `index.html`, lalu cek `GET ?action=ping` dan `GET ?action=bootstrap`.

Bila spreadsheet berada di Drive bersama, pastikan akun pelaksana Web App tetap
memiliki akses edit.

### Menu spreadsheet

Setelah file terpasang, menu **Bhakti Karya** menyediakan:

- **Migrasi / perbaiki spreadsheet** → `migrate()`
- **Cek status API** → ringkasan versi dan sheet
- **Cadangkan sekarang (makeCopy)** → salinan ke Drive
- **Pasang pengingat ringkasan harian** → pemicu harian pukul 21.00
- **Kirim ringkasan harian sekarang**

Email pemilik diisi di `CONFIG.OWNER_EMAIL` atau Script Property `OWNER_EMAIL`.
Bila kosong, ringkasan tetap dibuat tetapi tidak dikirim.

## 3. Format permintaan

### GET

```text
GET {API_URL}?action=bootstrap
GET {API_URL}?action=stok_live&since=2026-10-27T10:00:00.000Z
GET {API_URL}?action=track&nota=WGK-20261027-001
GET {API_URL}?action=profile&phone=081234567890
GET {API_URL}?action=poin&phone=081234567890
GET {API_URL}?action=admin&key=WGK-ADMIN-2026
GET {API_URL}?action=daily_summary&key=WGK-ADMIN-2026
```

`action` tidak peka huruf besar/kecil di server.

### POST

Frontend mengirim `Content-Type: text/plain;charset=utf-8` agar tidak memicu
preflight CORS yang tidak didukung Apps Script. Body adalah JSON:

```json
{
  "action": "checkout",
  "request_id": "REQ-ABC123",
  "items": [{ "produk_id": "P001", "jumlah": 2 }],
  "pelanggan": {
    "nama_lengkap": "Siti",
    "telepon": "081234567890",
    "alamat": "Jl. Contoh No. 1",
    "kelurahan": "Cilangkap",
    "kecamatan": "Tapos"
  },
  "metode_kirim": "antar",
  "metode_bayar": "cod",
  "lat": -6.403,
  "lng": 106.865,
  "catatan": "Titip di pos"
}
```

Aksi admin menyertakan `key` yang sama dengan `ADMIN_KEY`.

## 4. Format respons

Sukses:

```json
{ "ok": true, "data": { } }
```

Gagal:

```json
{
  "ok": false,
  "error": "Pesan yang dapat dibaca manusia.",
  "code": "DI_LUAR_AREA"
}
```

`code` opsional. Kode yang dipakai frontend:

| Kode | Arti | Tindakan UI |
| --- | --- | --- |
| `LOKASI_KOSONG` | Jarak tidak diketahui dan zona tidak dipilih | Minta lokasi/kelurahan |
| `DI_LUAR_AREA` | Jarak melebihi batas antar | Tawarkan ambil di toko |

Kegagalan HTTP, timeout, atau respons bukan JSON juga ditangani adapter dengan
pesan ramah dan tombol **Coba Lagi**.

## 5. Aksi GET

| Action | Parameter | Keterangan |
| --- | --- | --- |
| `ping` | – | Cek mode, versi, waktu server, timezone |
| `bootstrap` | – | Katalog, promo, kategori, zona, voucher katalog, kode promo, pengaturan, meta |
| `stok_live` | `since` (opsional, ISO) | Ringkasan stok per produk, aktivitas, `versi`, `diperbarui_pada` |
| `track` | `nota` | Satu pesanan lengkap untuk pelacakan |
| `profile` | `phone` | Pelanggan, pesanan, voucher, poin log, rutinitas, alert |
| `poin` | `phone` | Saldo poin, katalog voucher, voucher milik, riwayat, progres |
| `admin` | `key` | Seluruh data konsol pemilik |
| `daily_summary` | `key` | Ringkasan hari ini untuk WhatsApp/email |

### Contoh `stok_live`

```json
{
  "versi": 12,
  "diperbarui_pada": "2026-10-27T04:20:11.000Z",
  "tanggal": "2026-10-27",
  "produk": [
    {
      "id": "P001",
      "nama": "Beras Premium 5 kg",
      "nama_produk": "Beras Premium 5 kg",
      "satuan": "karung",
      "stok_awal_hari": 12,
      "masuk_hari": 0,
      "keluar_hari": 2,
      "sisa": 10,
      "status": "Menipis",
      "stok_key": "menipis",
      "updated_at": "2026-10-27T04:19:00.000Z"
    }
  ],
  "berubah": ["P001"],
  "aktivitas": [],
  "jumlah_produk": 21,
  "low_stock": 10,
  "toko_buka": true
}
```

Frontend memakai `since` untuk polling. Bila `since` kosong, server boleh
memakai cache 8 detik. Setiap penulisan stok menghapus cache.

## 6. Aksi POST publik

| Action | Body utama | Hasil |
| --- | --- | --- |
| `checkout` | `request_id`, `items`, `pelanggan`, `metode_kirim`, `metode_bayar`, `lat`/`lng` atau `kelurahan`, `voucher_kode`, `kode_promo`, `catatan` | Pesanan baru atau pesanan lama dengan `request_id` sama |
| `redeemVoucher` | `telepon`, `katalog_id` | Voucher pelanggan baru, saldo poin berkurang |
| `saveRoutine` | `telepon`, `id` (opsional), `nama`, `items` | Rutinitas tersimpan |
| `deleteRoutine` | `telepon`, `id` | Rutinitas dihapus |
| `subscribeAlert` | `produk_id`, `telepon`, `nama` | Alert stok dibuat/diperbarui |

### Body checkout

```json
{
  "action": "checkout",
  "request_id": "REQ-1750000000000",
  "items": [
    { "produk_id": "P001", "jumlah": 2 },
    { "produk_id": "P004", "jumlah": 1 }
  ],
  "pelanggan": {
    "nama_lengkap": "Siti",
    "telepon": "081234567890",
    "alamat": "Jl. Melati No. 8",
    "kelurahan": "Cilangkap",
    "kecamatan": "Tapos"
  },
  "metode_kirim": "antar",
  "metode_bayar": "qris",
  "lat": -6.4031,
  "lng": 106.8652,
  "voucher_kode": "VG-ABC123-456",
  "kode_promo": "HEMAT10",
  "catatan": "Rumah pagar hijau"
}
```

Aturan penting:

- `items` hanya berisi `produk_id` dan `jumlah`. Harga diabaikan.
- `metode_kirim`: `antar` atau `ambil`.
- `metode_bayar`: `cod`, `qris`, atau `transfer` (lihat aturan pemetaan di bawah).
- `bank_pilihan` (BCA/MANDIRI/BRI) dipakai bila `metode_bayar` = `transfer` lewat bank.
- `ewallet_pilihan` (GOPAY/OVO/DANA/SHOPEEPAY) dipakai bila transfer lewat e-wallet.
- Untuk `antar`, alamat wajib. Lokasi GPS atau kelurahan harus menghasilkan
  jarak; jika tidak, server membalas `LOKASI_KOSONG`.
- `voucher_kode` harus milik nomor pelanggan dan berstatus `tersedia`.
- `kode_promo` mengikuti masa berlaku, minimum belanja, kuota, dan status aktif.
- `request_id` sebaiknya unik per keranjang. Kirim ulang ID yang sama untuk
  retry aman.

### Pemetaan metode pembayaran

Server hanya menyimpan tiga nilai kanonik pada `metode_bayar`: `cod`, `qris`,
atau `transfer`. Metode asli disimpan di `metode_asal` agar label pelanggan dan
laporan tetap jelas.

| Nilai mentah | `metode_bayar` | Detail |
| --- | --- | --- |
| `cod` | `cod` | - |
| `qris` | `qris` | `qr_payload` hanya diisi untuk QRIS |
| `transfer` / `transfer_bca` / `bank` | `transfer` | `bank_pilihan` |
| `ewallet` / `ewallet_gopay` / `wallet` | `transfer` | `ewallet_pilihan` |
| kosong / tidak dikenal | `transfer` | tanpa detail provider |

`pembayaran_status`: `Menunggu Transfer Bank`, `Menunggu Transfer E-Wallet`,
`Menunggu Scan QRIS`, `Belum Dibayar (COD)`, atau `Dibayar` untuk transaksi kasir.
Pesanan lama yang sudah tersimpan sebagai `qris` tidak diubah otomatis; hanya
transaksi baru yang memakai aturan ini.

Untuk `kasirCheckout`, pelanggan tanpa nomor WhatsApp dicatat sebagai satu
pelanggan walk-in (default "Pelanggan Umum") dan tidak diberi poin. Nama yang
diisi tanpa nomor akan dipakai ulang sebagai pelanggan walk-in dengan nama yang
sama, sehingga tidak membuat baris baru setiap transaksi.

### Contoh hasil checkout

```json
{
  "nota_id": "WGK-20261027-003",
  "status": "Diterima",
  "subtotal": 150000,
  "diskon_promo": 10000,
  "diskon_reseller": 0,
  "subtotal_setelah_promo": 140000,
  "voucher_kode": "VG-ABC123-456",
  "voucher_diskon": 10000,
  "kode_promo": "HEMAT10",
  "diskon_kode": 5000,
  "ongkir": 0,
  "ongkir_gratis": true,
  "jarak_km": 1.82,
  "total_bayar": 125000,
  "poin_didapat": 12,
  "pembayaran_status": "Menunggu Pembayaran",
  "qr_payload": "QRIS.SIMULASI|WGK-20261027-003|125000",
  "items": [],
  "pelanggan": {}
}
```

Nilai di atas hanya contoh. Server selalu menghitung ulang.

## 7. Aksi POST admin

Semua aksi di bawah memerlukan `key`.

| Action | Body utama | Keterangan |
| --- | --- | --- |
| `kasirCheckout` | Sama seperti checkout, `sumber` diabaikan | Langsung `Tiba di Lokasi`, ambil di toko, poin diberikan |
| `updateOrderStatus` | `nota_id`, `status` | Majukan status; batal/kembali memicu pemulihan |
| `cancelOrder` | `nota_id`, `alasan` | Setara status `Dibatalkan` |
| `returnOrder` | `nota_id`, `alasan` | Setara status `Dikembalikan` |
| `saveProduct` | `produk` | Tambah/ubah produk; selisih stok dicatat |
| `deleteProduct` | `id` | Hapus; produk yang pernah terjual dinonaktifkan |
| `stockMutation` | `produk_id`, `jenis` (`masuk`/`keluar`), `jumlah`, `keterangan` | Mutasi stok manual |
| `savePromo` | Objek promo atau `promos: []` | Diskon persen/nominal, massal |
| `stopPromo` | `id` | Nonaktifkan promo |
| `deletePromo` | `id` | Hapus promo |
| `saveVoucherKatalog` | `nama`, `poin_dibutuhkan`, `tipe`, `nilai`, `min_belanja`, `masa_berlaku_hari`, `aktif` | Tambah/ubah katalog voucher |
| `saveSettings` | `settings` | Koordinat, ongkir, jam, poin, stok kritis |
| `saveZona` | Objek zona atau `zona: []` | Kelurahan, jarak, tarif |
| `saveKodePromo` | `kode`, `tipe`, `nilai`, `min_belanja`, `mulai`, `selesai`, `kuota`, `aktif` | Kode promo checkout |
| `stopKodePromo` | `id` | Nonaktifkan kode |
| `createBon` | `pelanggan_id`, `total`, `jatuh_tempo`, `keterangan`, `nota_id` | Bon baru |
| `payBon` | `bon_id`, `jumlah`, `tanggal`, `keterangan` | Pembayaran sebagian/penuh |
| `markCustomerType` | `pelanggan_id`, `tipe` (`umum`/`warung`) | Harga reseller |
| `notifyAlert` | `id` | Tandai diberitahu, kembalikan tautan WhatsApp |
| `deleteAlert` | `id` | Hapus alert |
| `backup` | – | `makeCopy` + catat waktu |
| `setup` | – | Jalankan `migrate()` |

### Body produk

```json
{
  "action": "saveProduct",
  "key": "WGK-ADMIN-2026",
  "produk": {
    "id": "P001",
    "nama_produk": "Beras Premium 5 kg",
    "kategori_id": "K01",
    "harga": 72000,
    "harga_beli": 65000,
    "harga_reseller": 70000,
    "stok": 20,
    "badge_status": "Terlaris",
    "alias": "beras brs premium",
    "deskripsi": "Beras pulen kemasan 5 kg.",
    "gambar": "https://...",
    "satuan": "karung",
    "min_order": 1,
    "aktif": true
  }
}
```

`id` kosong berarti produk baru. Selisih `stok` dengan stok lama dicatat sebagai
mutasi `masuk`/`keluar` dengan referensi `KATALOG`.

### Body promo

```json
{
  "action": "savePromo",
  "key": "WGK-ADMIN-2026",
  "produk_id": "P001",
  "tipe": "persen",
  "nilai": 10,
  "mulai": "2026-10-01",
  "selesai": "2026-10-31",
  "aktif": true
}
```

Untuk diskon massal, kirim `promos` berisi array objek yang sama.

### Body pengaturan

```json
{
  "action": "saveSettings",
  "key": "WGK-ADMIN-2026",
  "settings": {
    "toko_lat": -6.4025,
    "toko_lng": 106.864,
    "radius_gratis_km": 2,
    "min_belanja_gratis_ongkir": 100000,
    "faktor_jalan": 1.3,
    "maks_jarak_antar_km": 5,
    "tarif_dalam_radius": 8000,
    "tarif_per_km": 4000,
    "toko_buka": true,
    "jam_buka": "07:30",
    "jam_tutup": "18:00",
    "poin_per_rupiah": 10000,
    "low_stock": 10
  }
}
```

Nilai yang tidak dikirim tidak diubah. Angka negatif ditolak, radius dan batas
antar harus > 0, faktor jalan minimal 1.

## 8. Data admin

`GET ?action=admin` mengembalikan objek yang dipakai konsol pemilik:

- `produk`, `kategori`, `pelanggan`
- `pesanan` (sudah diperkaya item dan pelanggan)
- `stok_log`, `stok_harian`, `transaksi`
- `promo`, `zona_ongkir`
- `voucher_katalog`, `voucher_pelanggan`, `poin_log`
- `pengaturan`
- `bon`, `bon_bayar`
- `stok_alert`, `rutinitas`
- `kode_promo`
- `backup_log`
- `dashboard` (metrik, grafik, stok kritis)
- `meta` (versi, waktu, mode, cadangan terakhir)

Respons di-cache 10 detik dan dihapus setelah penulisan admin.

## 9. Skema spreadsheet

`migrate()` membuat sheet berikut bila belum ada dan menambahkan header yang
hilang. Kolom boleh ditambah di kanan; pembacaan memakai nama header.

| Sheet | Fungsi |
| --- | --- |
| `produk` | Katalog, harga jual/beli/reseller, stok, alias |
| `kategori` | Kategori dan ikon |
| `transaksi` | Catatan transaksi ringkas |
| `pesanan` | Header pesanan, diskon, ongkir, poin, status |
| `pesanan_detail` | Baris produk, harga normal/satuan, diskon promo |
| `pelanggan` | Profil, tipe, poin, total belanja |
| `stok_log` | Semua mutasi stok |
| `stok_harian` | Rekonsiliasi harian per produk |
| `promo` | Diskon produk |
| `zona_ongkir` | Tarif cadangan per kelurahan |
| `voucher_katalog` | Voucher yang dapat ditukar poin |
| `voucher_pelanggan` | Voucher milik pelanggan dan statusnya |
| `poin_log` | Riwayat poin masuk/keluar |
| `pengaturan` | Pasangan key/nilai |
| `bon` | Utang pelanggan |
| `bon_bayar` | Pembayaran bon |
| `stok_alert` | Daftar tunggu stok |
| `rutinitas` | Daftar belanja rutin (`items_json`) |
| `kode_promo` | Kode promo checkout dan kuota |
| `backup_log` | Riwayat cadangan |
| `meta` | Versi stok, waktu update, cadangan terakhir |

Data awal hanya diisi bila sheet kosong. Menjalankan `migrate()` berulang tidak
menggandakan data dan tidak menghapus data yang sudah ada.

## 10. Cache dan konkurensi

| Cache | Umur | Dihapus saat |
| --- | --- | --- |
| `wgk_bootstrap_v4` | 20 detik | Penulisan admin/stok |
| `wgk_stock_v4` | 8 detik | Setiap perubahan stok |
| `wgk_admin_v4` | 10 detik | Setiap penulisan admin |

- Checkout, penukaran voucher, perubahan status, mutasi stok, dan sebagian besar
  penulisan admin memakai `LockService` (`waitLock(25000)`).
- Checkout memeriksa ulang stok di dalam lock. Stok tidak boleh negatif.
- `request_id` mencegah pesanan ganda.
- `stock_restored`, `poin_diberikan`, dan `poin_dibalikkan` mencegah pemulihan
  ganda.

## 11. Uji cepat

```powershell
# Demo
node --test tests\rules.test.js tests\mock-flow.test.js

# Live (ganti URL)
Invoke-RestMethod "https://script.google.com/macros/s/XXX/exec?action=ping"
Invoke-RestMethod "https://script.google.com/macros/s/XXX/exec?action=bootstrap"
Invoke-RestMethod "https://script.google.com/macros/s/XXX/exec?action=stok_live"

# Admin
Invoke-RestMethod "https://script.google.com/macros/s/XXX/exec?action=admin&key=WGK-ADMIN-2026"
```

Jika respons berupa HTML, periksa akses deploy **Anyone**, URL `/exec`, dan
apakah `migrate()` sudah dijalankan.
