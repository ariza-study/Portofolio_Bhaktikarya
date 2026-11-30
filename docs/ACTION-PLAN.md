# DOKUMEN RENCANA KERJA (ACTION PLAN) PENGEMBANGAN PROYEK TOKITA
**Warung Grosir Bhakti Karya (Tokita)**  
**Lokasi Direktori Kerja:** `C:\Bhaktikarya` (Local Disk C:)  
**Status:** Menunggu Persetujuan Eksekusi (*Awaiting User Approval*) — *Belum ada kode produksi yang diubah.*

---

## 1. PENETAPAN RUANG KERJA & STRUKTUR FOLDER (`C:\Bhaktikarya`)

Sesuai instruksi Anda, **seluruh proses pengembangan, berkas cadangan, dokumentasi, dan aset hanya akan beroperasi 100% di dalam Local Disk `C:\Bhaktikarya`**. Tidak ada folder baru yang dibuat di luar direktori ini (tidak menggunakan direktori user `C:\Users\MyBook Hype AMD`).

### A. Struktur Folder yang Dipertahankan & Penyesuaian Aman (Zero-Breakage)
Agar tidak mengganggu fungsi codingan, link gambar, maupun hasil tampilan web:
1. **`assets/` (Dipertahankan Penuh):**
   - `assets/css/`: Memuat stylesheet utama `app.css` (tema kontras tinggi, tombol besar, font scaling).
   - `assets/js/`: Memuat modul inti: `config.js` (API aktif), `api.js` (GAS adapter), `rules.js`, `utils.js`, `icons.js`, `app-core.js`, `app-views.js`, `app-checkout.js`, dan `admin.js`.
   - `assets/img/`: Memuat logo toko `Logo Bhaktikarya.jpeg` dan aset visual pendukung.
2. **`img/` (Dipertahankan untuk Kompatibilitas Aset):**
   - Menyimpan logo `Logo Bhaktikarya.jpeg` agar seluruh tag `<img src="img/...">` maupun `<img src="assets/img/...">` tetap tampil sempurna tanpa broken link.
3. **`docs/` (Dipertahankan):**
   - Menyimpan dokumentasi teknis: `API.md`, `ASUMSI.md`, `BACKLOG.md`, `PANDUAN-OWNER.md`, serta dokumen rencana kerja ini (`ACTION-PLAN.md`).
4. **`tests/` (Dipertahankan):**
   - Menyimpan berkas uji logika: `rules.test.js` dan `mock-flow.test.js` untuk verifikasi kalkulasi diskon, ongkir, dan validasi transaksi.
5. **Folder `web statis`:**
   - Ditiadakan/dibersihkan sesuai instruksi.

---

## 2. ANALISIS AUDIT AWAL BERKAS DI `C:\Bhaktikarya`

### A. Berkas yang Akan Digabungkan Menjadi Halaman Utama Tunggal
- **Halaman User / Pembeli (`index.html`):**
  - Menggabungkan fungsionalitas terlengkap dari `index-wgk.html` (arsitektur SPA mandiri dengan keranjang, checkout GPS otomatis, lacak pesanan, akun profil, poin belanja, dan modal alert stok) ke dalam file utama tunggal: `C:\Bhaktikarya\index.html`.
  - **ISOLASI KEAMANAN TOTAL (HAK AKSES PEMBELI):**
    - Menghapus link/tombol `admin.html` (seperti yang terdapat di baris 744 `index-wgk.html`).
    - Menghapus pemuatan script `mock-admin.js` dari `index.html`.
    - Memastikan tidak ada logika, token, atau endpoint admin yang terekspos ke pembeli.
- **Halaman Admin / Pengelola Toko (`admin.html`):**
  - Menggabungkan seluruh 8 modul bisnis operasional dari `admin-wgk.html` ke dalam file utama tunggal: `C:\Bhaktikarya\admin.html`:
    1. *Stok Live Google Sheets* (sinkronisasi delta stok real-time).
    2. *Manajemen Promo* & *Voucher Belanja*.
    3. *Buku Bon / Piutang Pelanggan* (catat hutang warung & pelunasan tempo).
    4. *Database Pelanggan & Loyalitas Poin*.
    5. *Alert Stok Habis* (notifikasi "Kabari Saya" via WA saat barang restock).
    6. *Pengaturan Toko* (toggle instan buka/tutup toko, jam operasional, radius & tarif ongkir, koordinat GPS warung).
    7. *Kartu Stok Log* (audit mutasi barang masuk & keluar).
    8. *Katalog & Kasir Cepat*.

### B. Penanganan Berkas Redundan & Cadangan Lokal
- Sebelum berkas-berkas lama diarsipkan/dibersihkan, akan dibuatkan folder arsip cadangan lokal di dalam proyek: `C:\Bhaktikarya\backup_archive\`.
- Berkas yang diarsipkan setelah konsolidasi selesai & teruji 100%:
  - `index-wgk.html` & `admin-wgk.html`
  - Berkas multi-halaman sisa: `checkout.html`, `keranjang.html`, `nota.html`, `produk.html`, `profil.html`, `riwayat.html`, `daftar-harga.html`
  - `web-config.js` (karena API URL kosong, digantikan sepenuhnya oleh `config.js`).

---

## 3. DESAIN LAYOUT & UX PLAN (TARGET USIA 30 - 45 TAHUN)

### A. Standar Ergonomi Penglihatan & Tipografi
- **Font Utama:** `Plus Jakarta Sans` dipadukan dengan aksen display `Fraunces`.
- **Ukuran Tulisan Minimum:**
  - Teks paragraf/keterangan: minimal **15px - 16px** (tidak ada teks halus < 13px yang membuat mata cepat lelah).
  - Label harga produk: **18px - 22px bold** (terlihat jelas seketika).
  - Judul bagian (*Section heading*): **24px - 32px**.
- **Fitur Kontrol Skala Huruf Cepat (*Font Size Scaler*):**
  - Tersedia di bagian atas (header): tombol `[A]` Biasa (100%), `[A+]` Besar (120%), dan `[A++]` Ekstra Besar (140%), tersimpan di `localStorage` pembeli.

### B. Ukuran Komponen Interaktif & Area Sentuh
- **Tombol Aksi Utama (*CTA Buttons*):**
  - Tinggi tombol interaktif minimal **48px hingga 54px** (`min-h-[3.25rem]`).
  - *Padding* lebar dan radius lengkung bersahabat (`rounded-xl` / `rounded-2xl`).
  - Umpan balik sentuhan (*tactile touch feedback*): efek klik aktif visual (`active:scale-98`).
- **Kotak Pencarian (*Search Bar*):**
  - Input tinggi 52px dengan placeholder contoh spesifik: *"Cari beras, minyak, telur, kopi..."* dan tombol hapus cepat `[X]`.
- **Formulir Checkout Sederhana:**
  - Input teks berukuran tinggi minimal **48px** dengan batas tepi kontras jelas.
  - Kartu opsi metode pengantaran (*Diantar Kurir Warung* vs *Ambil Sendiri di Toko*) dapat dipilih dengan satu sentuhan jari lebar tanpa resiko salah pencet.

### C. Skema Warna Kontras Tinggi (WCAG AAA)
- **Warna Utama Toko:**
  - Hijau Daun Tua (*Forest Green*): `#0b4032` dan `#106149` (kontras kuat, sejuk, mencerminkan warung grosir terpercaya).
  - Latar Belakang Hangat (*Cream Surface*): `#f8faf8` / `#f6f4ed` (tidak menyilaukan mata seperti putih polos 100%).
  - Teks Badan (*Dark Ink*): `#15241f` / `#0f172a` (rasio kontras > 11:1 terhadap latar belakang putih/krem).
- **Warna Status Transaksi:**
  - Sukses/Tersedia: Hijau Zamrud tegas (`#047857`).
  - Menipis/Promo: Amber Emas matang (`#b45309`).
  - Habis/Batal: Merah Ruby pekat (`#be123c`).

### D. Alur Navigasi Intuitif
```text
[Buka index.html] 
       │
       ▼
[Katalog / Cari Produk] 
       │
       ▼
[Tambah ke Keranjang] 
       │
       ▼
[Checkout: Pilih Antar / Ambil] ──> [Hitung Jarak GPS & Ongkir Otomatis]
       │
       ▼
[Pilih QRIS / COD] 
       │
       ▼
[Kirim ke Google Spreadsheet] ──> [Terbit Nota & Tombol WhatsApp Otomatis]
```
- **Navigasi Bawah Seluler (*Mobile Bottom Nav*):** 4 tombol permanen di bawah layar HP: **Beranda**, **Katalog**, **Keranjang (badge merah jumlah barang)**, dan **Lacak Pesanan**.

---

## 4. PETA INTEGRASI SPREADSHEET API (GOOGLE APPS SCRIPT)

### A. Verifikasi Endpoint & Kunci Akses
- **File Konfigurasi Utama:** `C:\Bhaktikarya\assets\js\config.js`
- **URL Web App Google Apps Script Aktif:**
  `https://script.google.com/macros/s/AKfycbzfUfPunavNnj7DswqKkqfyVcQCp9Es_CHj68erGPduTTqJaC4rE4c-VflGxAqkLAXmNA/exec`
- **Kredensial Keamanan Admin:**
  - `ADMIN_PIN`: `'1234'` (proteksi UI konsol).
  - `ADMIN_KEY`: `'WGK-ADMIN-2026'` (token otentikasi wajib pada backend `Code.gs`).

### B. Pemisahan Hak Akses API
1. **Jalur Publik Pembeli (`index.html`):**
   - `action=bootstrap`: Membaca data katalog produk, kategori, promo, parameter ongkir.
   - `action=stok_live`: Sinkronisasi sisa stok produk secara real-time.
   - `action=track`: Melacak status pesanan pembeli berdasarkan nomor nota / nomor WhatsApp.
   - `action=checkout` (POST): Mengirim pesanan baru ke sheet `pesanan` & `pesanan_detail`, memotong stok barang dengan `LockService`, dan mengembalikan nota pesanan unik.
   - `action=subscribeAlert` (POST): Mendaftarkan nomor WhatsApp pembeli untuk restock alert saat stok habis.
   - **TIDAK ADA** akses ke data transaksi pembeli lain, catatan kasir, atau kunci admin.
2. **Jalur Khusus Admin (`admin.html`):**
   - Memerlukan parameter `key: CFG.ADMIN_KEY`.
   - `action=admin`: Membaca seluruh data operasional, mutasi stok, pelanggan, dan piutang/bon.
   - `action=updateorderstatus`: Mengubah status pesanan (`Baru` -> `Diproses` -> `Dikirim` -> `Selesai` / `Batal`).
   - `action=stockmutation`: Mengubah stok masuk/keluar langsung ke spreadsheet.
   - `action=saveproduct`, `action=savepromo`, `action=savevoucherkatalog`, `action=savesettings`.

---

## 5. TAHAPAN EKSEKUSI (STEP-BY-STEP EXECUTION PLAN)

Pekerjaan akan dieksekusi secara bertahap setelah persetujuan Anda:

| Langkah | Aksi yang Dikerjakan | Target Lokasi |
| :---: | :--- | :--- |
| **Langkah 1** | Membuat arsip cadangan lokal menyeluruh sebelum mengubah file apapun | `C:\Bhaktikarya\backup_archive\` |
| **Langkah 2** | Menyatukan dan menyempurnakan `index.html` (SPA lengkap, UI 30-45 tahun, isolasi admin 100%) | `C:\Bhaktikarya\index.html` |
| **Langkah 3** | Menyatukan dan menyempurnakan `admin.html` (12 modul bisnis lengkap, antarmuka lapang & jelas) | `C:\Bhaktikarya\admin.html` |
| **Langkah 4** | Sinkronisasi konfigurasi `assets/js/config.js` dan adapter `assets/js/api.js` agar langsung terhubung ke Google Apps Script | `C:\Bhaktikarya\assets\js\` |
| **Langkah 5** | Pembersihan berkas redundan sisa eksperimen lama ke dalam folder arsip lokal | `C:\Bhaktikarya\` |
| **Langkah 6** | Menjalankan pengujian otomatis & verifikasi end-to-end (baca stok, checkout, lacak nota, mutasi status admin) | `C:\Bhaktikarya\tests\` |

---
*Dokumen ini tersimpan secara fisik di `C:\Bhaktikarya\docs\ACTION-PLAN.md`.*
