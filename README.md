# Portofolio_Bhaktikarya

Aplikasi web e-commerce & manajemen operasional untuk **Warung Grosir Bhakti Karya** (Cilangkap, Tapos, Kota Depok). Proyek ini dibangun sebagai situs statis tanpa build tool atau `node_modules` menggunakan HTML5, Tailwind CSS (CDN), CSS3 kustom, Vanilla JavaScript (`window.WGK`), serta backend opsional berbasis Google Apps Script & Google Sheets.

## Arsitektur Utama

1. **Halaman Pembeli / Storefront (`index.html`)**
   - Katalog produk grosir dengan pencarian, filter kategori, pengurutan, dan halaman promo.
   - Keranjang belanja, rutinitas *Belanja Bulanan*, poin loyalitas, voucher, dan kode promo.
   - Checkout 3 langkah dengan perhitungan ongkir berbasis jarak/zona kelurahan, pilihan metode pembayaran (QRIS dinamis, Transfer Bank, E-Wallet, COD), integrasi pesan via WhatsApp, pelacakan nota pesanan, serta alert stok habis.
2. **Konsol Pemilik / Admin (`admin.html`)**
   - Akses berbasis PIN (`ADMIN_PIN` di `js/config.js`, default demo `1234`) dan kunci API (`ADMIN_KEY`).
   - Dashboard ringkasan harian dengan rentang 7/30 hari, kasir/POS penjualan langsung, manajemen pesanan (filter tanggal & pembayaran, aksi massal, pick-list cetak), inventori & stok live, katalog produk, promo produk, voucher & kode promo, bon pelanggan, data pelanggan, alert stok, log mutasi & rekonsiliasi stok, serta pengaturan toko & cadangan data.
   - Tampilan kartu untuk pesanan dan stok di HP, bar navigasi bawah, dan tabel lain berubah menjadi kartu berlabel di layar sempit.
   - Tautan `kasir.html` pada sidebar dan katalog admin membuka aplikasi Kasir POS &amp; Daftar Harga Cetak.
3. **Aplikasi Kasir / POS & Daftar Harga (`kasir.html`)**
   - Antarmuka Point of Sale (POS) split-screen modern (`css/kasir.css`, `js/kasir.js`) yang menggantikan `daftar-harga.html`.
   - Pencarian cepat produk (shortcut `/` atau `F2`), filter kategori dinamis & promo, mode Grid Kartu POS vs Tabel Daftar Harga, tipe harga Normal/Reseller, validasi kode promo, kalkulator pembayaran (Tunai + hitung kembalian, QRIS, Transfer Bank, Kasbon/Bon), cetak struk thermal 58mm/80mm, cetak daftar harga A4, kirim struk ke WhatsApp, serta mode offline berbasis `MockDB` (`localStorage`).
4. **Backend Google Apps Script (`apps-script/Code.gs`)**
   - Web App API untuk Google Spreadsheet yang menangani validasi transaksi, perhitungan ulang harga/ongkir/diskon/poin di sisi server, stok live, bon, dan backup spreadsheet.
   - Mode **Live** aktif saat `API_URL` pada `js/config.js` terisi URL Web App `/exec`.
   - Mode **Demo** (berbasis `localStorage` browser) dapat dijalankan kapan saja dengan mengakses `?demo=1` pada URL atau mengosongkan `API_URL`.

## Struktur Folder

```text
Portofolio_Bhaktikarya/
├── apps-script/
│   └── Code.gs              # Backend API Google Apps Script & Google Sheets
├── css/
│   ├── app.css              # Stylesheet utama aplikasi (tema, komponen, font scaling)
│   ├── kasir.css            # Stylesheet POS Kasir split-screen & print thermal 58mm/80mm / A4
│   └── style.css            # Stylesheet tambahan
├── docs/
│   ├── ACTION-PLAN.md       # Rencana kerja pengembangan dan struktur proyek
│   ├── API.md               # Kontrak API frontend-backend dan panduan deploy Apps Script
│   ├── ASUMSI.md            # Asumsi bisnis, aturan pembulatan, dan batasan sistem
│   ├── BACKLOG.md           # Daftar fitur, backlog, dan status sprint
│   └── PANDUAN-OWNER.md     # Panduan operasional untuk pemilik toko
├── img/
│   ├── Logo Bhaktikarya.jpeg # Logo Warung Grosir Bhakti Karya
│   └── placeholder.svg      # Gambar cadangan (fallback) jika gambar produk tidak tersedia
├── js/
│   ├── admin.js             # Logika antarmuka Konsol Pemilik (admin.html)
│   ├── api.js               # Adapter komunikasi API (Live HTTP GAS / Demo MockDB)
│   ├── app-checkout.js      # Logika checkout, ongkir, pembayaran, dan WhatsApp
│   ├── app-core.js          # State utama, navigasi, profil, dan keranjang storefront
│   ├── app-views.js         # Rendering katalog, promo, pesanan, poin, dan akun
│   ├── app.js               # Utilitas/fallback handler tambahan
│   ├── config.js            # Konfigurasi API_URL, ADMIN_PIN, ADMIN_KEY, dan info toko
│   ├── daftar-harga.js      # Script legacy daftar harga cetak
│   ├── demo-data.js         # Data contoh tambahan
│   ├── icons.js             # Set ikon SVG inline tanpa dependency eksternal
│   ├── kasir.js             # Logika utama POS Kasir (keranjang, pembayaran, struk, offline fallback)
│   ├── mock-admin.js        # Simulasi endpoint admin untuk mode demo
│   ├── mock-checkout.js     # Simulasi kalkulasi checkout & promo untuk mode demo
│   ├── mock-db.js           # Penyimpanan localStorage untuk mode demo
│   ├── mock-orders.js       # Simulasi manajemen pesanan untuk mode demo
│   ├── mock-owner.js        # Simulasi fitur pemilik tambahan untuk mode demo
│   ├── mock-seed.js         # Data awal (seed) untuk mode demo
│   ├── rules.js             # Aturan bisnis frontend (diskon, ongkir, stok, poin)
│   ├── tailwind-config.js   # Konfigurasi tema Tailwind
│   ├── theme-init.js        # Inisialisasi tema & skala huruf
│   └── utils.js             # Helper format rupiah, tanggal, nomor HP, sanitasi URL gambar
├── .gitignore               # Daftar file/folder yang diabaikan Git
├── admin.html               # Halaman Konsol Pemilik
├── index.html               # Halaman utama pembeli (Storefront)
├── kasir.html               # Aplikasi Kasir (POS) & Daftar Harga Cetak
└── README.md                # Dokumentasi proyek
```

## Dokumentasi Teknis (`docs/`)

- [`docs/API.md`](docs/API.md) — Spesifikasi endpoint `GET`/`POST`, mode Demo vs Live, dan langkah deploy Google Apps Script.
- [`docs/ASUMSI.md`](docs/ASUMSI.md) — Aturan bisnis (`js/rules.js` dan `apps-script/Code.gs`), perhitungan ongkir, diskon, serta `request_id`.
- [`docs/PANDUAN-OWNER.md`](docs/PANDUAN-OWNER.md) — Panduan penggunaan Konsol Pemilik (`admin.html`) sehari-hari.
- [`docs/ACTION-PLAN.md`](docs/ACTION-PLAN.md) — Rencana kerja pengembangan dan penataan modul proyek.
- [`docs/BACKLOG.md`](docs/BACKLOG.md) — Catatan status pengerjaan dan daftar backlog fitur.
- [`docs/PROGRESS.md`](docs/PROGRESS.md) — Checklist progres Fase 1–3, item yang belum selesai, dan urutan eksekusi berikutnya.

## Cara Menjalankan Proyek

1. **Menggunakan Live Server / Web Server Lokal (Direkomendasikan):**
   - Buka folder `Portofolio_Bhaktikarya` di VS Code, klik kanan `index.html`, lalu pilih **Open with Live Server**.
   - Atau jalankan server lokal dari terminal:
     ```bash
     python -m http.server 8000
     ```
     Lalu buka `http://localhost:8000/index.html` (storefront) atau `http://localhost:8000/admin.html` (konsol pemilik).
2. **Menjalankan Mode Demo Offline (Tanpa Server/Spreadsheet):**
   - Tambahkan `?demo=1` pada URL, misalnya `index.html?demo=1` atau `admin.html?demo=1` (PIN default demo: `1234`).
3. **Membuka Langsung di Browser:**
   - Buka file `index.html` atau `admin.html` secara langsung di browser modern.
