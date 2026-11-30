/**
 * ============================================================================
 *  WARUNG GROSIR BHAKTI KARYA — API GOOGLE APPS SCRIPT
 * ============================================================================
 *  Backend untuk storefront statis (index.html), daftar harga, dan konsol
 *  pemilik (admin.html). Semua angka uang dihitung ulang di sini.
 *
 *  CARA SINGKAT:
 *   1. Buat Google Spreadsheet, lalu Extensions > Apps Script.
 *   2. Tempel file ini ke Code.gs dan simpan.
 *   3. Jalankan fungsi migrate() sekali (izinkan akses).
 *   4. Deploy > New deployment > Web app:
 *        Execute as       : Me
 *        Who has access   : Anyone
 *      Salin URL yang berakhiran /exec.
 *   5. Isi API_URL di js/config.js dengan URL tersebut.
 *   6. Samakan ADMIN_KEY di bawah dengan ADMIN_KEY di js/config.js.
 *
 *  Panduan lengkap: README.md dan docs/API.md
 * ============================================================================
 */

/* ========================================================================== */
/*  KONFIGURASI                                                               */
/* ========================================================================== */

var CONFIG = {
  /* Kosongkan bila script terikat (bound) pada spreadsheet.
     Bila standalone, isi dengan ID spreadsheet (bagian di antara /d/ dan /edit). */
  SPREADSHEET_ID: '',

  /* Kunci API untuk aksi admin. WAJIB diganti sebelum dipakai produksi.
     Nilai ini juga dapat ditimpa lewat Script Properties dengan nama ADMIN_KEY. */
  ADMIN_KEY: 'WGK-ADMIN-2026',

  /* Email pemilik untuk ringkasan harian opsional. Kosongkan bila tidak dipakai. */
  OWNER_EMAIL: '',

  TIMEZONE: 'Asia/Jakarta',

  /* CacheService: umur cache dalam detik. Stok selalu dihapus saat stok berubah. */
  CACHE_BOOTSTRAP_SECONDS: 20,
  CACHE_STOCK_SECONDS: 8,
  CACHE_ADMIN_SECONDS: 10,

  MAX_LINES: 60,
  MAX_QTY_PER_LINE: 999,
  MAX_LOG_ROWS: 150,

  STORE: {
    nama: 'Warung Grosir Bhakti Karya',
    nama_singkat: 'Bhakti Karya',
    tagline: 'Grosir lengkap, harga bersahabat',
    alamat: 'Cilangkap, Kec. Tapos, Kota Depok, Jawa Barat',
    kecamatan: 'Tapos',
    kelurahan: 'Cilangkap',
    kota: 'Kota Depok',
    telepon: '0812-3456-7890',
    whatsapp: '6281234567890',
    jam_buka: 'Setiap hari, 07.30-18.00 WIB'
  }
};

var STATUSES = ['Diterima', 'Dikemas', 'Dalam Kurir', 'Tiba di Lokasi'];
var CANCEL_STATUSES = ['Dibatalkan', 'Dikembalikan'];

var STATUS_TIME_FIELD = {
  'Diterima': 'diterima_at',
  'Dikemas': 'dikemas_at',
  'Dalam Kurir': 'dikirim_at',
  'Tiba di Lokasi': 'tiba_at'
};

var SETTINGS_DEFAULTS = {
  toko_lat: -6.4025,
  toko_lng: 106.8640,
  radius_gratis_km: 2,
  min_belanja_gratis_ongkir: 100000,
  faktor_jalan: 1.3,
  maks_jarak_antar_km: 5,
  tarif_dalam_radius: 8000,
  tarif_per_km: 4000,
  toko_buka: true,
  jam_buka: '07:30',
  jam_tutup: '18:00',
  poin_per_rupiah: 10000,
  low_stock: 10
};

/* Urutan kolom menentukan header saat sheet baru dibuat. Jika Anda menambah
   kolom di kanan, API tetap membaca berdasarkan nama header. */
var TABLES = {
  produk: [
    'id', 'nama_produk', 'kategori_id', 'harga', 'harga_beli', 'harga_reseller',
    'stok', 'penjualan', 'badge_status', 'alias', 'deskripsi', 'gambar', 'satuan',
    'min_order', 'aktif', 'created_at', 'updated_at'
  ],
  kategori: ['id', 'nama_kategori', 'ikon', 'urutan', 'created_at'],
  transaksi: [
    'id', 'nota_id', 'tanggal', 'total_bayar', 'status', 'metode_bayar',
    'metode_asal', 'metode_kirim', 'ongkir', 'created_at'
  ],
  pesanan: [
    'nota_id', 'request_id', 'pelanggan_id', 'tanggal', 'status', 'metode_kirim',
    'metode_bayar', 'metode_asal', 'bank_pilihan', 'ewallet_pilihan', 'sumber',
    'ongkir', 'ongkir_gratis', 'jarak_km', 'zona_id',
    'kurang_belanja', 'gratis_potensi', 'subtotal', 'diskon_promo',
    'diskon_reseller', 'subtotal_setelah_promo', 'voucher_kode', 'voucher_diskon',
    'kode_promo', 'diskon_kode', 'total_bayar', 'poin_didapat', 'poin_diberikan',
    'poin_dibalikkan', 'stock_restored', 'toko_tutup', 'toko_pesan', 'catatan',
    'pembayaran_status', 'qr_payload', 'diterima_at', 'dikemas_at', 'dikirim_at',
    'tiba_at', 'is_new_customer', 'alasan_batal', 'created_at', 'updated_at'
  ],
  pesanan_detail: [
    'id', 'nota_id', 'pelanggan_id', 'produk_id', 'nama_produk', 'jumlah',
    'harga_normal', 'harga_satuan', 'diskon_promo', 'subtotal', 'created_at'
  ],
  pelanggan: [
    'id', 'nama_lengkap', 'telepon', 'alamat', 'kecamatan', 'kelurahan',
    'kota', 'tipe', 'poin', 'total_belanja', 'created_at', 'updated_at'
  ],
  stok_log: [
    'id', 'produk_id', 'nama_produk', 'jenis', 'jumlah', 'keterangan',
    'tanggal', 'stok_sebelum', 'stok_sesudah', 'referensi', 'created_at'
  ],
  stok_harian: [
    'id', 'tanggal', 'produk_id', 'stok_awal_hari', 'masuk_hari', 'keluar_hari',
    'sisa', 'updated_at'
  ],
  promo: [
    'id', 'produk_id', 'tipe', 'nilai', 'mulai', 'selesai', 'aktif',
    'created_at', 'updated_at'
  ],
  zona_ongkir: ['id', 'kelurahan', 'kecamatan', 'jarak_km', 'tarif', 'aktif'],
  voucher_katalog: [
    'id', 'nama', 'poin_dibutuhkan', 'tipe', 'nilai', 'min_belanja',
    'masa_berlaku_hari', 'aktif', 'created_at', 'updated_at'
  ],
  voucher_pelanggan: [
    'id', 'kode', 'pelanggan_id', 'katalog_id', 'status', 'tgl_tukar',
    'tgl_kedaluwarsa', 'nota_pakai', 'created_at', 'updated_at'
  ],
  poin_log: [
    'id', 'pelanggan_id', 'jenis', 'jumlah', 'saldo_sebelum', 'saldo_sesudah',
    'keterangan', 'referensi', 'tanggal'
  ],
  pengaturan: ['key', 'nilai', 'updated_at'],
  bon: [
    'id', 'pelanggan_id', 'nota_id', 'total', 'sisa', 'status', 'jatuh_tempo',
    'keterangan', 'created_at', 'updated_at'
  ],
  bon_bayar: ['id', 'bon_id', 'jumlah', 'tanggal', 'keterangan', 'created_at'],
  stok_alert: [
    'id', 'pelanggan_id', 'produk_id', 'telepon', 'nama', 'status',
    'created_at', 'updated_at'
  ],
  rutinitas: ['id', 'pelanggan_id', 'nama', 'items_json', 'created_at', 'updated_at'],
  kode_promo: [
    'id', 'kode', 'tipe', 'nilai', 'min_belanja', 'mulai', 'selesai',
    'kuota', 'terpakai', 'aktif', 'created_at', 'updated_at'
  ],
  backup_log: ['id', 'waktu', 'nama', 'jumlah_json'],
  meta: ['key', 'nilai']
};

var ENGINE_VERSION = 5;
var MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/* ========================================================================== */
/*  DATA AWAL (dipakai hanya saat sheet masih kosong)                         */
/* ========================================================================== */

var KATEGORI_SEED = [
  { id: 'K01', nama_kategori: 'Sembako', ikon: '🌾', urutan: 1 },
  { id: 'K02', nama_kategori: 'Minuman', ikon: '🥤', urutan: 2 },
  { id: 'K03', nama_kategori: 'Snack', ikon: '🍪', urutan: 3 },
  { id: 'K04', nama_kategori: 'Tisu & Kebersihan', ikon: '🧻', urutan: 4 },
  { id: 'K05', nama_kategori: 'Bumbu Dapur', ikon: '🧂', urutan: 5 },
  { id: 'K06', nama_kategori: 'Perawatan', ikon: '🧼', urutan: 6 }
];

var PRODUK_SEED = [
  { id: 'P001', nama_produk: 'Beras Premium Pandan Wangi 5 kg', kategori_id: 'K01', harga: 68500, harga_beli: 61000, stok: 24, badge_status: 'Terlaris', alias: 'beras pandan wangi', deskripsi: 'Beras pulen premium kemasan karung 5 kg. Cocok untuk kebutuhan harian keluarga maupun warung makan.', gambar: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=700&q=80', satuan: 'karung 5 kg', min_order: 1 },
  { id: 'P002', nama_produk: 'Minyak Goreng Sawit 2 L', kategori_id: 'K01', harga: 36500, harga_beli: 33500, stok: 18, badge_status: 'Stok Bulanan', alias: 'minyak goreng', deskripsi: 'Minyak goreng jernih kemasan pouch 2 liter. Hemat untuk stok dapur sebulan.', gambar: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=700&q=80', satuan: 'pouch 2 L', min_order: 1 },
  { id: 'P003', nama_produk: 'Gula Pasir Kristal 1 kg', kategori_id: 'K01', harga: 17500, harga_beli: 15800, stok: 42, badge_status: 'Terlaris', alias: 'gula pasir', deskripsi: 'Gula pasir putih kristal kemasan 1 kg. Bersih, mudah larut, dan cocok untuk semua masakan.', gambar: 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?auto=format&fit=crop&w=700&q=80', satuan: 'pack 1 kg', min_order: 1 },
  { id: 'P004', nama_produk: 'Telur Ayam Negeri 1 kg', kategori_id: 'K01', harga: 29500, harga_beli: 27000, stok: 30, badge_status: '', alias: 'telur ayam', deskripsi: 'Telur ayam negeri segar grade A. Harga grosir lebih hemat untuk kebutuhan warung dan rumah tangga.', gambar: 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=700&q=80', satuan: 'kg', min_order: 1 },
  { id: 'P005', nama_produk: 'Mi Instan Goreng Combo 1 Dus (40 pcs)', kategori_id: 'K01', harga: 128000, harga_beli: 113000, stok: 12, badge_status: 'Combo Serbu', alias: 'mi instan dus', deskripsi: 'Satu dus isi 40 bungkus mi instan goreng rasa favorit. Paling pas untuk stok warung.', gambar: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=700&q=80', satuan: 'dus 40 pcs', min_order: 1 },
  { id: 'P006', nama_produk: 'Kopi Bubuk Robusta 250 g', kategori_id: 'K02', harga: 21000, harga_beli: 17500, stok: 35, badge_status: 'Stok Bulanan', alias: 'kopi bubuk', deskripsi: 'Kopi robusta giling halus dengan aroma kuat. Kemasan 250 gram, cocok untuk seduhan harian.', gambar: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=700&q=80', satuan: 'pack 250 g', min_order: 1 },
  { id: 'P007', nama_produk: 'Teh Celup Melati 50 Kantung', kategori_id: 'K02', harga: 14500, harga_beli: 12000, stok: 50, badge_status: '', alias: 'teh celup', deskripsi: 'Teh celup wangi melati isi 50 kantung. Praktis disajikan dingin maupun hangat.', gambar: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=700&q=80', satuan: 'box 50 kantong', min_order: 1 },
  { id: 'P008', nama_produk: 'Air Mineral 600 ml 1 Dus (24 btl)', kategori_id: 'K02', harga: 42000, harga_beli: 37000, stok: 20, badge_status: 'Combo Serbu', alias: 'air mineral dus', deskripsi: 'Air mineral kemasan 600 ml dalam satu dus isi 24 botol. Cocok untuk acara dan stok warung.', gambar: 'https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=700&q=80', satuan: 'dus 24 botol', min_order: 1 },
  { id: 'P009', nama_produk: 'Susu UHT Cokelat 1 L', kategori_id: 'K02', harga: 18500, harga_beli: 16200, stok: 16, badge_status: '', alias: 'susu uht', deskripsi: 'Susu UHT rasa cokelat kemasan 1 liter. Simpan di suhu ruang sebelum dibuka.', gambar: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=700&q=80', satuan: 'kotak 1 L', min_order: 1 },
  { id: 'P010', nama_produk: 'Keripik Singkong Pedas 200 g', kategori_id: 'K03', harga: 12000, harga_beli: 9500, stok: 40, badge_status: 'Combo Serbu', alias: 'keripik singkong', deskripsi: 'Keripik singkong renyah dengan bumbu pedas manis. Kemasan 200 gram, resealable.', gambar: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=700&q=80', satuan: 'pack 200 g', min_order: 1 },
  { id: 'P011', nama_produk: 'Biskuit Kelapa 300 g', kategori_id: 'K03', harga: 16500, harga_beli: 13700, stok: 28, badge_status: '', alias: 'biskuit kelapa', deskripsi: 'Biskuit renyah dengan taburan kelapa. Cocok untuk camilan keluarga dan sajian tamu.', gambar: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=700&q=80', satuan: 'kaleng 300 g', min_order: 1 },
  { id: 'P012', nama_produk: 'Kacang Atom 150 g', kategori_id: 'K03', harga: 9500, harga_beli: 7500, stok: 33, badge_status: '', alias: 'kacang atom', deskripsi: 'Kacang atom gurih dan renyah kemasan 150 gram. Camilan praktis untuk segala suasana.', gambar: 'https://images.unsplash.com/photo-1599599810694-b5b37304c041?auto=format&fit=crop&w=700&q=80', satuan: 'pack 150 g', min_order: 1 },
  { id: 'P013', nama_produk: 'Tisu Wajah 250 Lembar', kategori_id: 'K04', harga: 15500, harga_beli: 12800, stok: 26, badge_status: 'Terlaris', alias: 'tisu wajah', deskripsi: 'Tisu wajah lembut isi 250 lembar. Kuat menyerap dan aman untuk kulit.', gambar: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?auto=format&fit=crop&w=700&q=80', satuan: 'box 250 lembar', min_order: 1 },
  { id: 'P014', nama_produk: 'Tisu Gulung 10 Roll', kategori_id: 'K04', harga: 38000, harga_beli: 33000, stok: 14, badge_status: 'Stok Bulanan', alias: 'tisu gulung', deskripsi: 'Tisu gulung 2 ply isi 10 roll. Hemat untuk kebutuhan toilet dan dapur.', gambar: 'https://images.unsplash.com/photo-1585832770485-e61310b24b32?auto=format&fit=crop&w=700&q=80', satuan: 'pack 10 roll', min_order: 1 },
  { id: 'P015', nama_produk: 'Sabun Mandi Cair Refill 1 L', kategori_id: 'K06', harga: 27500, harga_beli: 23500, stok: 22, badge_status: '', alias: 'sabun mandi cair', deskripsi: 'Sabun mandi cair refill 1 liter dengan aroma segar. Praktis untuk isi ulang pump bottle.', gambar: 'https://images.unsplash.com/photo-1584305574647-0cc949a2bb9f?auto=format&fit=crop&w=700&q=80', satuan: 'pouch 1 L', min_order: 1 },
  { id: 'P016', nama_produk: 'Deterjen Bubuk 1,8 kg', kategori_id: 'K04', harga: 41000, harga_beli: 36500, stok: 17, badge_status: '', alias: 'deterjen bubuk', deskripsi: 'Deterjen bubuk konsentrat kemasan 1,8 kg. Efektif mengangkat noda dan wangi tahan lama.', gambar: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?auto=format&fit=crop&w=700&q=80', satuan: 'pack 1,8 kg', min_order: 1 },
  { id: 'P017', nama_produk: 'Kecap Manis 1 L', kategori_id: 'K05', harga: 18500, harga_beli: 15800, stok: 30, badge_status: '', alias: 'kecap manis', deskripsi: 'Kecap manis kental dari kedelai pilihan. Kemasan 1 liter untuk kebutuhan dapur.', gambar: 'https://images.unsplash.com/photo-1588449118542-4f8a1a8b0b8f?auto=format&fit=crop&w=700&q=80', satuan: 'botol 1 L', min_order: 1 },
  { id: 'P018', nama_produk: 'Saus Sambal 1 L', kategori_id: 'K05', harga: 16500, harga_beli: 13900, stok: 8, badge_status: '', alias: 'saus sambal', deskripsi: 'Saus sambal pedas kemasan 1 liter. Cocok untuk warung makan dan stok rumah.', gambar: 'https://images.unsplash.com/photo-1472476443507-c7a5948772fc?auto=format&fit=crop&w=700&q=80', satuan: 'botol 1 L', min_order: 1 }
];

PRODUK_SEED.forEach(function (p) {
  if (p.harga_reseller === undefined) p.harga_reseller = Math.round(p.harga * 0.95);
  if (p.alias === undefined) p.alias = '';
});

var ZONA_SEED = [
  { id: 'Z01', kelurahan: 'Cilangkap', kecamatan: 'Tapos', jarak_km: 1.2, tarif: 0, aktif: true },
  { id: 'Z02', kelurahan: 'Tapos', kecamatan: 'Tapos', jarak_km: 2.8, tarif: 12000, aktif: true },
  { id: 'Z03', kelurahan: 'Sukamaju Baru', kecamatan: 'Tapos', jarak_km: 3.4, tarif: 15000, aktif: true },
  { id: 'Z04', kelurahan: 'Jatijajar', kecamatan: 'Tapos', jarak_km: 4.2, tarif: 18000, aktif: true },
  { id: 'Z05', kelurahan: 'Cimpaeun', kecamatan: 'Tapos', jarak_km: 5.4, tarif: 22000, aktif: true },
  { id: 'Z06', kelurahan: 'Kalisuren', kecamatan: 'Tapos', jarak_km: 6.1, tarif: 25000, aktif: true },
  { id: 'Z07', kelurahan: 'Lainnya', kecamatan: 'Tapos', jarak_km: 8, tarif: 30000, aktif: true }
];

var VOUCHER_SEED = [
  { id: 'V01', nama: 'Voucher Belanja Rp10.000', poin_dibutuhkan: 100, tipe: 'nominal', nilai: 10000, min_belanja: 100000, masa_berlaku_hari: 30, aktif: true },
  { id: 'V02', nama: 'Voucher Belanja Rp30.000', poin_dibutuhkan: 250, tipe: 'nominal', nilai: 30000, min_belanja: 250000, masa_berlaku_hari: 30, aktif: true },
  { id: 'V03', nama: 'Voucher Belanja Rp75.000', poin_dibutuhkan: 500, tipe: 'nominal', nilai: 75000, min_belanja: 500000, masa_berlaku_hari: 30, aktif: true }
];

function kodePromoSeed() {
  var now = new Date();
  var start = new Date(now.getTime() - 10 * 86400000).toISOString();
  var end = new Date(now.getTime() + 30 * 86400000).toISOString();
  return [
    { id: 'KP01', kode: 'HEMAT10', tipe: 'persen', nilai: 10, min_belanja: 50000, mulai: start, selesai: end, kuota: 100, terpakai: 0, aktif: true },
    { id: 'KP02', kode: 'ONGKIR8RB', tipe: 'nominal', nilai: 8000, min_belanja: 0, mulai: start, selesai: end, kuota: 0, terpakai: 0, aktif: true }
  ];
}

/* ========================================================================== */
/*  MENU SPREADSHEET                                                          */
/* ========================================================================== */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Bhakti Karya')
    .addItem('Migrasi / perbaiki spreadsheet', 'menuMigrate')
    .addItem('Cek status API', 'menuStatus')
    .addItem('Cadangkan sekarang (makeCopy)', 'menuBackup')
    .addSeparator()
    .addItem('Pasang pengingat ringkasan harian', 'menuInstallTrigger')
    .addItem('Kirim ringkasan harian sekarang', 'menuSendSummary')
    .addToUi();
}

function menuMigrate() {
  try {
    var result = migrate();
    var lines = Object.keys(result.sheets).map(function (name) {
      return '- ' + name + ': ' + result.sheets[name] + ' baris';
    }).join('\n');
    SpreadsheetApp.getUi().alert(
      'Migrasi selesai.\n\n' + lines +
      '\n\nProduk baru: ' + result.seeded.produk +
      '\nKategori baru: ' + result.seeded.kategori +
      '\nPengaturan baru: ' + result.seeded.pengaturan +
      '\nZona baru: ' + result.seeded.zona +
      '\nVoucher baru: ' + result.seeded.voucher +
      '\nKode promo baru: ' + result.seeded.kode_promo +
      '\n\nJangan lupa deploy Web App dan mengisi API_URL di config.js.'
    );
  } catch (err) {
    SpreadsheetApp.getUi().alert('Migrasi gagal: ' + errorMessage(err));
  }
}

function menuStatus() {
  requireSetupQuiet();
  var counts = {};
  Object.keys(TABLES).forEach(function (name) {
    counts[name] = readTable(name).length;
  });
  var lines = Object.keys(counts).map(function (name) {
    return '- ' + name + ': ' + counts[name];
  }).join('\n');
  SpreadsheetApp.getUi().alert(
    'API Bhakti Karya aktif.\n\n' + lines +
    '\n\nADMIN_KEY sumber: ' + (scriptAdminKey() === CONFIG.ADMIN_KEY ? 'konstanta Code.gs' : 'Script Properties') +
    '\nVersi stok: ' + getMeta('versi_stok', 1) +
    '\nCadangan terakhir: ' + (getMeta('backup_terakhir', '') || 'belum ada') +
    '\nZona waktu: ' + CONFIG.TIMEZONE
  );
}

function menuBackup() {
  try {
    var result = backupSpreadsheet();
    SpreadsheetApp.getUi().alert('Cadangan dibuat:\n' + result.nama + '\n' + result.waktu);
  } catch (err) {
    SpreadsheetApp.getUi().alert('Cadangan gagal: ' + errorMessage(err));
  }
}

function menuInstallTrigger() {
  installTriggers();
  SpreadsheetApp.getUi().alert('Pengingat ringkasan harian dipasang sekitar pukul 21.00 WIB.');
}

function menuSendSummary() {
  try {
    var res = sendDailySummaryEmail();
    SpreadsheetApp.getUi().alert(res.sent
      ? 'Ringkasan dikirim ke ' + (CONFIG.OWNER_EMAIL || 'email pemilik') + '.'
      : 'Ringkasan dibuat. Isi CONFIG.OWNER_EMAIL untuk mengirim email.');
  } catch (err) {
    SpreadsheetApp.getUi().alert('Gagal membuat ringkasan: ' + errorMessage(err));
  }
}

/* ========================================================================== */
/*  MIGRASI / SETUP                                                           */
/* ========================================================================== */

/**
 * Membuat sheet/kolom yang belum ada, mengisi data awal bila kosong, dan
 * merapikan pengaturan. AMAN dijalankan berulang: data yang sudah ada tidak
 * dihapus dan nilai pengaturan yang sudah diubah pemilik tidak ditimpa.
 */
function migrate() {
  var ss = getSpreadsheet();
  var result = {
    spreadsheet_id: ss.getId(),
    spreadsheet_url: ss.getUrl(),
    sheets: {},
    seeded: { produk: 0, kategori: 0, pengaturan: 0, zona: 0, voucher: 0, kode_promo: 0 }
  };

  Object.keys(TABLES).forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    ensureHeaders(sheet, TABLES[name]);
    styleSheet(sheet, TABLES[name]);
  });

  if (readTable('kategori').length === 0) {
    var now = new Date().toISOString();
    KATEGORI_SEED.forEach(function (k) {
      appendObject('kategori', Object.assign({ created_at: now }, k));
      result.seeded.kategori += 1;
    });
  }

  if (readTable('produk').length === 0) {
    var nowIso = new Date().toISOString();
    PRODUK_SEED.forEach(function (p) {
      appendObject('produk', Object.assign({}, p, {
        penjualan: 0,
        aktif: true,
        created_at: nowIso,
        updated_at: nowIso
      }));
      result.seeded.produk += 1;
    });
  }

  Object.keys(SETTINGS_DEFAULTS).forEach(function (key) {
    var exists = readTable('pengaturan').some(function (row) {
      return String(row.key) === key;
    });
    if (!exists) {
      appendObject('pengaturan', { key: key, nilai: SETTINGS_DEFAULTS[key], updated_at: new Date().toISOString() });
      result.seeded.pengaturan += 1;
    }
  });

  if (readTable('zona_ongkir').length === 0) {
    ZONA_SEED.forEach(function (z) {
      appendObject('zona_ongkir', Object.assign({}, z));
      result.seeded.zona += 1;
    });
  }

  if (readTable('voucher_katalog').length === 0) {
    var ts = new Date().toISOString();
    VOUCHER_SEED.forEach(function (v) {
      appendObject('voucher_katalog', Object.assign({ created_at: ts, updated_at: ts }, v));
      result.seeded.voucher += 1;
    });
  }

  if (readTable('kode_promo').length === 0) {
    var ts2 = new Date().toISOString();
    kodePromoSeed().forEach(function (k) {
      appendObject('kode_promo', Object.assign({ created_at: ts2, updated_at: ts2 }, k));
      result.seeded.kode_promo += 1;
    });
  }

  if (!getMeta('created_at', '')) setMeta('created_at', new Date().toISOString());
  if (!getMeta('versi_stok', '')) setMeta('versi_stok', 1);
  if (!getMeta('stok_diperbarui', '')) setMeta('stok_diperbarui', new Date().toISOString());
  setMeta('version', ENGINE_VERSION);

  if (result.seeded.produk > 0 && readTable('stok_log').length === 0) {
    PRODUK_SEED.forEach(function (p) {
      appendObject('stok_log', {
        id: makeLogId(),
        nama_produk: p.nama_produk,
        produk_id: p.id,
        jenis: 'masuk',
        jumlah: p.stok,
        keterangan: 'Stok awal katalog',
        tanggal: new Date().toISOString(),
        stok_sebelum: 0,
        stok_sesudah: p.stok,
        referensi: 'SETUP',
        created_at: new Date().toISOString()
      });
    });
  }

  rebuildTodayDaily(readProducts());
  invalidateCache();

  Object.keys(TABLES).forEach(function (name) {
    result.sheets[name] = readTable(name).length;
  });

  return result;
}

function setupSpreadsheet() {
  return migrate();
}

/* ========================================================================== */
/*  AKSES DATA SHEET                                                          */
/* ========================================================================== */

function getSpreadsheet() {
  if (CONFIG.SPREADSHEET_ID) return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet tidak ditemukan. Isi CONFIG.SPREADSHEET_ID pada Code.gs atau jalankan script dari spreadsheet.');
  }
  return ss;
}

function getSheetOrThrow(name) {
  var sheet = getSpreadsheet().getSheetByName(name);
  if (!sheet) {
    throw new Error('Sheet "' + name + '" belum ada. Jalankan migrate() terlebih dahulu.');
  }
  return sheet;
}

function sheetHeaders(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
}

function readTable(name) {
  var sheet = getSpreadsheet().getSheetByName(name);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var headers = sheetHeaders(sheet);
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var rows = [];

  values.forEach(function (row) {
    var hasValue = row.some(function (cell) { return cell !== '' && cell !== null; });
    if (!hasValue) return;
    var obj = {};
    headers.forEach(function (header, index) {
      if (!header) return;
      obj[header] = normalizeCell(row[index]);
    });
    rows.push(obj);
  });

  return rows;
}

function appendObject(name, obj) {
  var sheet = getSheetOrThrow(name);
  var headers = sheetHeaders(sheet);
  if (!headers.length || !headers[0]) {
    headers = TABLES[name].slice();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  var row = headers.map(function (header) {
    if (!header) return '';
    var value = obj[header];
    return value === undefined || value === null ? '' : value;
  });
  sheet.appendRow(row);
}

function updateById(name, idField, idValue, patch) {
  var sheet = getSheetOrThrow(name);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Data pada sheet ' + name + ' masih kosong.');

  var headers = sheetHeaders(sheet);
  var idCol = headers.indexOf(idField);
  if (idCol === -1) throw new Error('Kolom ' + idField + ' tidak ditemukan pada sheet ' + name + '.');

  var ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
  var rowNumber = -1;
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === String(idValue).trim()) {
      rowNumber = i + 2;
      break;
    }
  }
  if (rowNumber === -1) {
    throw new Error('Data dengan ' + idField + ' "' + idValue + '" tidak ditemukan pada sheet ' + name + '.');
  }

  var range = sheet.getRange(rowNumber, 1, 1, headers.length);
  var values = range.getValues()[0];
  headers.forEach(function (header, index) {
    if (Object.prototype.hasOwnProperty.call(patch, header)) {
      values[index] = patch[header] === undefined || patch[header] === null ? '' : patch[header];
    }
  });
  range.setValues([values]);
}

function deleteById(name, idField, idValue) {
  var sheet = getSheetOrThrow(name);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Data pada sheet ' + name + ' masih kosong.');

  var headers = sheetHeaders(sheet);
  var idCol = headers.indexOf(idField);
  if (idCol === -1) throw new Error('Kolom ' + idField + ' tidak ditemukan pada sheet ' + name + '.');

  var ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === String(idValue).trim()) {
      sheet.deleteRow(i + 2);
      return;
    }
  }
  throw new Error('Data dengan ' + idField + ' "' + idValue + '" tidak ditemukan.');
}

function ensureHeaders(sheet, headers) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var hasAny = existing.some(function (h) { return h !== ''; });

  if (!hasAny) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    return;
  }

  var missing = headers.filter(function (h) { return existing.indexOf(h) === -1; });
  if (missing.length) {
    sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
  }
}

function styleSheet(sheet, headers) {
  var headerRange = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length));
  headerRange
    .setFontWeight('bold')
    .setFontColor('#ffffff')
    .setBackground('#14532d')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 32);

  var widths = {
    id: 90,
    produk_id: 95,
    nota_id: 150,
    pelanggan_id: 95,
    nama_produk: 240,
    keterangan: 220,
    deskripsi: 260,
    gambar: 180,
    created_at: 150,
    updated_at: 150,
    tanggal: 150,
    items_json: 260
  };
  Object.keys(widths).forEach(function (header) {
    var index = headers.indexOf(header);
    if (index !== -1) sheet.setColumnWidth(index + 1, widths[header]);
  });
}

/* ========================================================================== */
/*  CACHE, META, DAN PENGATURAN                                               */
/* ========================================================================== */

var CACHE_KEYS = {
  bootstrap: 'wgk_bootstrap_v5',
  stock: 'wgk_stock_v5',
  admin: 'wgk_admin_v5'
};

function cacheGet(key) {
  try {
    var raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function cachePut(key, value, seconds) {
  try {
    CacheService.getScriptCache().put(key, JSON.stringify(value), seconds || 15);
  } catch (err) {
    /* cache bersifat opsional */
  }
}

function invalidateCache() {
  try {
    CacheService.getScriptCache().removeAll([
      CACHE_KEYS.bootstrap, CACHE_KEYS.stock, CACHE_KEYS.admin
    ]);
  } catch (err) {
    /* abaikan */
  }
}

function invalidateStockCache() {
  invalidateCache();
}

var _metaCache = null;

function getMetaMap() {
  if (_metaCache) return _metaCache;
  var out = {};
  readTable('meta').forEach(function (row) {
    if (row.key !== undefined && row.key !== '') out[String(row.key)] = row.nilai;
  });
  _metaCache = out;
  return out;
}

function getMeta(key, fallback) {
  var map = getMetaMap();
  return map[String(key)] === undefined || map[String(key)] === '' ? fallback : map[String(key)];
}

function setMeta(key, value) {
  var map = getMetaMap();
  map[String(key)] = value;
  var timestamp = new Date().toISOString();
  var existing = readTable('meta').some(function (row) { return String(row.key) === String(key); });
  if (existing) {
    updateById('meta', 'key', key, { nilai: value });
  } else {
    appendObject('meta', { key: key, nilai: value, updated_at: timestamp });
  }
}

function bumpStockMeta(at) {
  var version = toNum(getMeta('versi_stok', 1)) + 1;
  setMeta('versi_stok', version);
  setMeta('stok_diperbarui', at || new Date().toISOString());
  return version;
}

function readSettingsRows() {
  var raw = {};
  readTable('pengaturan').forEach(function (row) {
    var key = row.key !== undefined ? row.key : row.nilai_key;
    if (key !== undefined && key !== '') raw[String(key)] = row.nilai !== undefined ? row.nilai : row.value;
  });
  return raw;
}

var _settingsCache = null;

function getSettings() {
  if (_settingsCache) return _settingsCache;
  _settingsCache = mergeSettings(Object.assign({}, SETTINGS_DEFAULTS, readSettingsRows()));
  return _settingsCache;
}

function clearSettingsCache() {
  _settingsCache = null;
}

function setSettingsPatch(patch) {
  var now = new Date().toISOString();
  var existing = {};
  readTable('pengaturan').forEach(function (row) { existing[String(row.key)] = true; });
  Object.keys(patch || {}).forEach(function (key) {
    if (existing[key]) {
      updateById('pengaturan', 'key', key, { nilai: patch[key], updated_at: now });
    } else {
      appendObject('pengaturan', { key: key, nilai: patch[key], updated_at: now });
    }
  });
  clearSettingsCache();
  invalidateCache();
}

/* ========================================================================== */
/*  NORMALISASI & PEMBANTU                                                    */
/* ========================================================================== */

function readProducts() {
  return readTable('produk').map(function (p) {
    p.id = String(p.id || '');
    p.kategori_id = String(p.kategori_id || '');
    p.harga = toNum(p.harga);
    p.harga_beli = toNum(p.harga_beli);
    p.harga_reseller = toNum(p.harga_reseller);
    p.stok = toNum(p.stok);
    p.penjualan = toNum(p.penjualan);
    p.min_order = Math.max(1, Math.floor(toNum(p.min_order) || 1));
    p.aktif = toBool(p.aktif, true);
    p.nama_produk = String(p.nama_produk || '').trim();
    p.alias = String(p.alias || '');
    p.satuan = String(p.satuan || 'pcs');
    return p;
  });
}

function readCustomers() {
  return readTable('pelanggan').map(function (c) {
    c.id = String(c.id || '');
    c.telepon = normalizePhone(c.telepon);
    c.poin = toNum(c.poin);
    c.total_belanja = toNum(c.total_belanja);
    c.tipe = String(c.tipe || 'umum').toLowerCase() === 'warung' ? 'warung' : 'umum';
    return c;
  });
}

function getKategori() {
  return readTable('kategori').map(function (k) {
    k.id = String(k.id || '');
    k.urutan = toNum(k.urutan);
    return k;
  }).sort(function (a, b) {
    return a.urutan - b.urutan;
  });
}

function attachKategori(products, kategori) {
  var map = {};
  (kategori || []).forEach(function (k) { map[String(k.id)] = k.nama_kategori; });
  return products.map(function (p) {
    p.kategori_nama = map[String(p.kategori_id)] || 'Lainnya';
    return p;
  });
}

function readPromos() {
  return readTable('promo').map(function (p) {
    p.id = String(p.id || '');
    p.produk_id = String(p.produk_id || '');
    p.nilai = toNum(p.nilai);
    p.aktif = toBool(p.aktif, true);
    return p;
  });
}

function readZones() {
  return readTable('zona_ongkir').map(function (z) {
    z.id = String(z.id || '');
    z.jarak_km = toNum(z.jarak_km);
    z.tarif = toNum(z.tarif);
    z.aktif = toBool(z.aktif, true);
    return z;
  });
}

function readVoucherCatalog() {
  return readTable('voucher_katalog').map(function (v) {
    v.id = String(v.id || '');
    v.poin_dibutuhkan = toNum(v.poin_dibutuhkan);
    v.nilai = toNum(v.nilai);
    v.min_belanja = toNum(v.min_belanja);
    v.masa_berlaku_hari = toNum(v.masa_berlaku_hari);
    v.aktif = toBool(v.aktif, true);
    return v;
  });
}

function readVoucherCustomers() {
  return readTable('voucher_pelanggan').map(function (v) {
    v.id = String(v.id || '');
    v.kode = String(v.kode || '');
    v.pelanggan_id = String(v.pelanggan_id || '');
    v.katalog_id = String(v.katalog_id || '');
    v.status = String(v.status || 'tersedia');
    return v;
  });
}

function readPoinLog() {
  return readTable('poin_log').map(function (l) {
    l.pelanggan_id = String(l.pelanggan_id || '');
    l.jumlah = toNum(l.jumlah);
    l.saldo_sebelum = toNum(l.saldo_sebelum);
    l.saldo_sesudah = toNum(l.saldo_sesudah);
    return l;
  });
}

function readRoutines() {
  return readTable('rutinitas').map(function (r) {
    r.pelanggan_id = String(r.pelanggan_id || '');
    var items = [];
    try {
      items = JSON.parse(String(r.items_json || '[]'));
    } catch (err) {
      items = [];
    }
    r.items = Array.isArray(items) ? items : [];
    delete r.items_json;
    return r;
  });
}

function readAlerts() {
  return readTable('stok_alert').map(function (a) {
    a.id = String(a.id || '');
    a.produk_id = String(a.produk_id || '');
    a.telepon = normalizePhone(a.telepon);
    return a;
  });
}

function readBon() {
  return readTable('bon').map(function (b) {
    b.total = toNum(b.total);
    b.sisa = toNum(b.sisa);
    return b;
  });
}

function readBonBayar() {
  return readTable('bon_bayar').map(function (b) {
    b.jumlah = toNum(b.jumlah);
    return b;
  });
}

function readKodePromo() {
  return readTable('kode_promo').map(function (k) {
    k.id = String(k.id || '');
    k.kode = String(k.kode || '').trim().toUpperCase();
    k.nilai = toNum(k.nilai);
    k.min_belanja = toNum(k.min_belanja);
    k.kuota = toNum(k.kuota);
    k.terpakai = toNum(k.terpakai);
    k.aktif = toBool(k.aktif, true);
    return k;
  });
}

function findProduct(id) {
  var products = readProducts();
  for (var i = 0; i < products.length; i++) {
    if (String(products[i].id) === String(id)) return products[i];
  }
  return null;
}

function findCustomerByPhone(customers, phone) {
  var normalized = normalizePhone(phone);
  if (String(normalized).replace(/\D/g, '').length < 6) return null;
  for (var i = 0; i < (customers || []).length; i++) {
    if (normalizePhone(customers[i].telepon) === normalized) return customers[i];
  }
  return null;
}

/* Pelanggan kasir tanpa nomor tidak boleh membuat baris baru tiap transaksi.
   Satu nama walk-in (default "Pelanggan Umum") dipakai ulang selama telepon kosong. */
function findWalkinCustomer(customers, nama, phone) {
  if (String(normalizePhone(phone)).replace(/\D/g, '').length >= 6) return null;
  var target = String(cleanText(nama || '', 120) || 'Pelanggan Umum').trim().toLowerCase();
  for (var i = 0; i < (customers || []).length; i++) {
    var existingPhone = String(customers[i].telepon || '').replace(/\D/g, '');
    if (existingPhone) continue;
    var existingName = String(customers[i].nama_lengkap || '').trim().toLowerCase();
    if (existingName === target) return customers[i];
  }
  return null;
}

var BANK_CODES = ['BCA', 'MANDIRI', 'BRI'];
var EWALLET_CODES = ['GOPAY', 'OVO', 'DANA', 'SHOPEEPAY'];

function providerCode(choice, allowed, raw, prefixes) {
  var value = String(choice || '').trim().toUpperCase();
  if (allowed.indexOf(value) !== -1) return value;
  var source = String(raw || '').toLowerCase();
  for (var i = 0; i < prefixes.length; i++) {
    if (source.indexOf(prefixes[i]) === 0) {
      var candidate = source.slice(prefixes[i].length).toUpperCase();
      if (allowed.indexOf(candidate) !== -1) return candidate;
    }
  }
  return '';
}

/* Kanonik: hanya cod, qris, atau transfer. Semua metode lain masuk transfer bank,
   tidak boleh lagi disimpan sebagai qris. */
function resolvePayment(rawMethod, bankChoice, walletChoice, isKasir) {
  var raw = String(rawMethod || '').trim().toLowerCase();
  if (!raw) raw = isKasir ? 'cod' : 'transfer';
  if (raw === 'cod') return { metode: 'cod', asal: 'cod', bank: '', wallet: '' };
  if (raw === 'qris') return { metode: 'qris', asal: 'qris', bank: '', wallet: '' };
  if (raw.indexOf('transfer') === 0 || raw.indexOf('bank') === 0 || raw === 'tf') {
    return {
      metode: 'transfer',
      asal: raw,
      bank: providerCode(bankChoice, BANK_CODES, raw, ['transfer_', 'bank_']),
      wallet: ''
    };
  }
  if (raw.indexOf('ewallet') === 0 || raw.indexOf('wallet') === 0 || raw === 'e-wallet') {
    return {
      metode: 'transfer',
      asal: raw,
      bank: '',
      wallet: providerCode(walletChoice, EWALLET_CODES, raw, ['ewallet_', 'wallet_'])
    };
  }
  return {
    metode: 'transfer',
    asal: raw,
    bank: providerCode(bankChoice, BANK_CODES, raw, ['transfer_', 'bank_']),
    wallet: ''
  };
}

function paymentStatusLabel(payment, isKasir) {
  if (isKasir) return 'Dibayar';
  if (payment.metode === 'cod') return 'Belum Dibayar (COD)';
  if (payment.metode === 'qris') return 'Menunggu Scan QRIS';
  if (payment.wallet) return 'Menunggu Transfer E-Wallet';
  return 'Menunggu Transfer Bank';
}

function findZone(zones, payload, customer) {
  var list = (zones || []).filter(function (z) { return z.aktif !== false; });
  var id = payload && payload.zona_id;
  if (id) {
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
  }
  var kel = String((payload && payload.kelurahan) || (customer && customer.kelurahan) || '').trim().toLowerCase();
  var kec = String((payload && payload.kecamatan) || (customer && customer.kecamatan) || '').trim().toLowerCase();
  for (var j = 0; j < list.length; j++) {
    var z = list[j];
    if (kel && String(z.kelurahan).toLowerCase() === kel) {
      if (!kec || !z.kecamatan || String(z.kecamatan).toLowerCase() === kec) return z;
    }
  }
  return null;
}

function buildOrderContext() {
  var products = readProducts();
  var customers = readCustomers();
  var details = readTable('pesanan_detail');

  var productMap = {};
  products.forEach(function (p) { productMap[String(p.id)] = p; });

  var customerMap = {};
  customers.forEach(function (c) { customerMap[String(c.id)] = c; });

  var detailMap = {};
  details.forEach(function (d) {
    var key = String(d.nota_id);
    if (!detailMap[key]) detailMap[key] = [];
    detailMap[key].push(d);
  });

  return {
    products: products,
    productMap: productMap,
    customers: customers,
    customerMap: customerMap,
    details: details,
    detailMap: detailMap
  };
}

function buildTimeline(order) {
  var status = String(order.status || 'Diterima');
  var cancelled = isCancelStatus(status);
  var current = STATUSES.indexOf(status);
  var descriptions = {
    'Diterima': 'Pesanan tercatat di sistem toko.',
    'Dikemas': 'Pesanan sedang disiapkan oleh tim gudang.',
    'Dalam Kurir': 'Pesanan diantar menuju lokasi Anda.',
    'Tiba di Lokasi': 'Pesanan diterima di alamat tujuan.'
  };
  if (cancelled) {
    return [{
      status: status,
      label: status,
      description: status === 'Dikembalikan' ? 'Pesanan dikembalikan dan stok dipulihkan.' : 'Pesanan dibatalkan dan stok dipulihkan.',
      at: order.updated_at || null,
      done: true,
      current: true
    }];
  }
  return STATUSES.map(function (name, index) {
    return {
      status: name,
      label: name,
      description: descriptions[name],
      at: order[STATUS_TIME_FIELD[name]] || null,
      done: current >= index,
      current: current === index
    };
  });
}

function nextId(prefix, table, field, pad) {
  var rows = readTable(table);
  var idField = field || 'id';
  var max = 0;
  rows.forEach(function (row) {
    var n = parseInt(String(row[idField] || '').replace(/\D/g, ''), 10) || 0;
    if (n > max) max = n;
  });
  return prefix + String(max + 1).padStart(pad || 3, '0');
}

function makeNota(now) {
  var datePart = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMdd');
  var existing = {};
  readTable('pesanan').forEach(function (o) { existing[String(o.nota_id)] = true; });

  for (var i = 0; i < 30; i++) {
    var suffix = String(Math.floor(1000 + Math.random() * 9000));
    var nota = 'WGK-' + datePart + '-' + suffix;
    if (!existing[nota]) return nota;
  }
  return 'WGK-' + datePart + '-' + String(Date.now()).slice(-5);
}

function makeLogId() {
  return 'LOG-' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyyMMddHHmmss') +
    '-' + String(Math.floor(100 + Math.random() * 900));
}

function nowIso() {
  return new Date().toISOString();
}

function dateKey(value) {
  var date = value instanceof Date ? value : new Date(value || Date.now());
  if (isNaN(date.getTime())) return '';
  return Utilities.formatDate(date, CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function localDateKey(value) {
  return dateKey(value);
}

function addDays(date, amount) {
  var d = new Date(date.getTime());
  d.setDate(d.getDate() + amount);
  return d;
}

function shortLabel(key) {
  if (!key) return '';
  var parts = String(key).split('-');
  var month = parseInt(parts[1], 10) - 1;
  return String(parseInt(parts[2], 10)) + ' ' + (MONTHS_ID[month] || '');
}

function dateMs(value) {
  if (!value) return 0;
  var d = value instanceof Date ? value : new Date(value);
  var ms = d.getTime();
  return isNaN(ms) ? 0 : ms;
}

function normalizeCell(value) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value.trim();
  return value;
}

function toNum(value) {
  if (typeof value === 'number') return isFinite(value) ? value : 0;
  var s = String(value === undefined || value === null ? '' : value).trim();
  if (!s) return 0;
  s = s.replace(/[^\d,.\-]/g, '');
  if (s.indexOf(',') !== -1) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  var n = Number(s);
  return isFinite(n) ? n : 0;
}

function toBool(value, fallback) {
  if (typeof value === 'boolean') return value;
  var s = String(value === undefined || value === null ? '' : value).trim().toLowerCase();
  if (['true', '1', 'ya', 'yes', 'aktif'].indexOf(s) !== -1) return true;
  if (['false', '0', 'tidak', 'no', 'nonaktif'].indexOf(s) !== -1) return false;
  return fallback === undefined ? false : fallback;
}

function normalizePhone(phone) {
  var p = String(phone || '').replace(/[^\d+]/g, '');
  if (p.indexOf('+62') === 0) p = '0' + p.slice(3);
  else if (p.indexOf('62') === 0) p = '0' + p.slice(2);
  if (/^8\d{8,12}$/.test(p)) p = '0' + p;
  return p;
}

function phoneOk(phone) {
  var p = normalizePhone(phone).replace(/\D/g, '');
  return p.length >= 9 && p.length <= 15;
}

function cleanText(value, maxLength) {
  var s = String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
  if (maxLength && s.length > maxLength) s = s.slice(0, maxLength);
  /* Cegah teks pengguna dieksekusi sebagai formula di Google Sheets. */
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function cleanUrl(value) {
  var s = cleanText(value, 800);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(img|assets)\//i.test(s)) return s;
  return '';
}

function requireAdmin(key) {
  var expected = scriptAdminKey();
  if (!expected) throw new Error('ADMIN_KEY belum diatur pada backend.');
  if (String(key || '') !== String(expected)) {
    throw new Error('Kunci admin tidak valid. Periksa ADMIN_KEY di js/config.js dan Code.gs.');
  }
}

function scriptAdminKey() {
  var fromProps = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  return fromProps || CONFIG.ADMIN_KEY;
}

function requireSetupQuiet() {
  var ss = getSpreadsheet();
  var missing = Object.keys(TABLES).filter(function (name) {
    return !ss.getSheetByName(name);
  });
  if (missing.length) {
    throw new Error('Spreadsheet belum siap. Jalankan migrate() sekali. Sheet hilang: ' + missing.join(', '));
  }
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    return fn();
  } finally {
    try { lock.releaseLock(); } catch (e) { /* abaikan */ }
  }
}

function parseBody(e) {
  var body;
  if (e && e.postData && e.postData.contents) {
    var raw = String(e.postData.contents).replace(/^\uFEFF/, '').trim();
    try {
      body = JSON.parse(raw);
    } catch (err) {
      throw new Error('Body permintaan bukan JSON yang valid.');
    }
  } else if (e && e.parameter) {
    body = Object.assign({}, e.parameter);
  } else {
    body = {};
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Body permintaan tidak valid.');
  }
  return body;
}

function jsonOutput(payload) {
  var text = JSON.stringify(payload, function (key, value) {
    return value instanceof Date ? value.toISOString() : value;
  });
  return ContentService
    .createTextOutput(text)
    .setMimeType(ContentService.MimeType.JSON);
}

function errorMessage(err) {
  if (!err) return 'Terjadi kesalahan tidak dikenal.';
  return String(err.message || err).replace(/^Error:\s*/, '');
}

/* ========================================================================== */
/*  ATURAN BISNIS (SALINAN DARI js/rules.js)                                   */
/* ========================================================================== */

function num(v) {
  var n = Number(v);
  return isFinite(n) ? n : 0;
}

function round2(v) {
  return Math.round(num(v) * 100) / 100;
}

function roundRupiah(v) {
  return Math.round(num(v));
}

function mergeSettings(settings) {
  var out = {};
  Object.keys(SETTINGS_DEFAULTS).forEach(function (key) { out[key] = SETTINGS_DEFAULTS[key]; });
  Object.keys(settings || {}).forEach(function (key) {
    if (settings[key] !== undefined && settings[key] !== null && settings[key] !== '') out[key] = settings[key];
  });
  ['radius_gratis_km', 'min_belanja_gratis_ongkir', 'faktor_jalan', 'maks_jarak_antar_km',
    'tarif_dalam_radius', 'tarif_per_km', 'toko_lat', 'toko_lng', 'poin_per_rupiah', 'low_stock'
  ].forEach(function (key) { out[key] = num(out[key]); });
  out.toko_buka = out.toko_buka === true || out.toko_buka === 'true' ||
    out.toko_buka === 'TRUE' || out.toko_buka === 1 || out.toko_buka === '1';
  return out;
}

function isActiveWindow(start, end, now) {
  var t = (now ? new Date(now) : new Date()).getTime();
  if (start) {
    var s = new Date(start).getTime();
    if (!isNaN(s) && t < s) return false;
  }
  if (end) {
    var e = new Date(end);
    if (!isNaN(e.getTime())) {
      /* "selesai" berupa tanggal dianggap berlaku sampai akhir hari itu. */
      if (String(end).length <= 10) e.setHours(23, 59, 59, 999);
      if (t > e.getTime()) return false;
    }
  }
  return true;
}

function daysLeftLabel(end, now) {
  if (!end) return '';
  var e = new Date(end);
  if (isNaN(e.getTime())) return '';
  if (String(end).length <= 10) e.setHours(23, 59, 59, 999);
  var diff = e.getTime() - (now ? new Date(now).getTime() : Date.now());
  if (diff <= 0) return 'Berakhir';
  var hours = Math.ceil(diff / 3600000);
  if (hours <= 24) return 'Berakhir ' + hours + ' jam lagi';
  var days = Math.ceil(diff / 86400000);
  return 'Berakhir ' + days + ' hari lagi';
}

function promoDiscount(harga, promo) {
  if (!promo) return 0;
  var base = num(harga);
  var nilai = num(promo.nilai);
  if (String(promo.tipe).toLowerCase() === 'persen') {
    return Math.min(base, Math.round(base * Math.min(Math.max(nilai, 0), 100) / 100));
  }
  return Math.min(base, Math.max(0, Math.round(nilai)));
}

function activePromoFor(produkId, promos, now, harga) {
  var best = null;
  var bestDisc = -1;
  (promos || []).forEach(function (promo) {
    if (String(promo.produk_id) !== String(produkId)) return;
    if (promo.aktif === false || promo.aktif === 'false') return;
    if (!isActiveWindow(promo.mulai, promo.selesai, now)) return;
    var disc = promoDiscount(harga === undefined ? 100 : harga, promo);
    if (!best || disc > bestDisc) {
      best = Object.assign({}, promo);
      bestDisc = disc;
    }
  });
  return best;
}

function promoBadge(promo) {
  if (!promo) return '';
  if (String(promo.tipe).toLowerCase() === 'persen') return '-' + num(promo.nilai) + '%';
  return 'Hemat ' + Math.round(num(promo.nilai) / 1000) + 'rb';
}

/**
 * Harga yang dipakai pelanggan.
 * - Pelanggan warung/reseller memakai harga_reseller (bila ada).
 * - Promo dihitung dari harga normal; pelanggan selalu mendapat harga terendah.
 */
function priceFor(produk, promos, customer, now) {
  var harga = num(produk && produk.harga);
  var reseller = num(produk && produk.harga_reseller);
  var promo = activePromoFor(produk && produk.id, promos, now, harga);
  var promoDisc = promo ? promoDiscount(harga, promo) : 0;
  var promoPrice = Math.max(0, harga - promoDisc);
  var isReseller = !!(customer && String(customer.tipe || '').toLowerCase() === 'warung' && reseller > 0);
  var basePrice = isReseller ? Math.min(reseller, promoPrice) : promoPrice;
  var diskonPromo = promo ? Math.max(0, harga - promoPrice) : 0;
  var diskonReseller = isReseller ? Math.max(0, Math.min(harga, reseller) - basePrice) : 0;
  return {
    harga: harga,
    harga_normal: harga,
    harga_reseller: reseller > 0 ? reseller : 0,
    harga_efektif: Math.round(basePrice),
    harga_satuan: Math.round(basePrice),
    diskon_promo: diskonPromo,
    diskon_reseller: diskonReseller,
    total_diskon: Math.max(0, harga - Math.round(basePrice)),
    promo: promo ? {
      id: promo.id,
      produk_id: promo.produk_id,
      tipe: promo.tipe,
      nilai: num(promo.nilai),
      mulai: promo.mulai || '',
      selesai: promo.selesai || '',
      badge: promoBadge(promo),
      berakhir: daysLeftLabel(promo.selesai, now)
    } : null,
    tipe_harga: isReseller ? 'warung' : (promo ? 'promo' : 'normal')
  };
}

function activePromoProducts(produkList, promos, customer, now) {
  return (produkList || []).filter(function (p) {
    return p.aktif !== false && activePromoFor(p.id, promos, now);
  }).map(function (p) {
    return Object.assign({}, p, priceFor(p, promos, customer, now));
  }).filter(function (p) {
    return p.promo && p.harga_efektif < p.harga_normal;
  }).sort(function (a, b) {
    return b.total_diskon - a.total_diskon;
  });
}

function haversineKm(lat1, lon1, lat2, lon2) {
  var a = [lat1, lon1, lat2, lon2].map(Number);
  if (a.some(function (v) { return !isFinite(v); })) return null;
  var toRad = function (d) { return d * Math.PI / 180; };
  var Rearth = 6371;
  var dLat = toRad(a[2] - a[0]);
  var dLon = toRad(a[3] - a[1]);
  var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a[0])) * Math.cos(toRad(a[2])) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * Rearth * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function roadKm(straightKm, faktor) {
  if (straightKm === null || straightKm === undefined || !isFinite(Number(straightKm))) return null;
  return round2(Number(straightKm) * (num(faktor) || 1));
}

function distanceInfo(opts) {
  var o = opts || {};
  var settings = mergeSettings(o.settings);
  if (o.lat !== undefined && o.lat !== null && o.lat !== '' &&
      o.lng !== undefined && o.lng !== null && o.lng !== '') {
    var straight = haversineKm(settings.toko_lat, settings.toko_lng, o.lat, o.lng);
    if (straight !== null) {
      return {
        sumber: 'koordinat',
        jarak_garis_km: round2(straight),
        jarak_km: roadKm(straight, settings.faktor_jalan)
      };
    }
  }
  if (o.zona && num(o.zona.jarak_km) > 0) {
    return {
      sumber: 'zona',
      jarak_garis_km: null,
      jarak_km: round2(o.zona.jarak_km),
      zona: o.zona
    };
  }
  return { sumber: 'tidak_ada', jarak_km: null, jarak_garis_km: null };
}

/**
 * Hitung ongkir dari jarak (km) dan subtotal setelah promo.
 *  - ambil di toko selalu gratis.
 *  - jarak <= radius DAN belanja >= minimum -> gratis.
 *  - jarak <= radius tetapi belanja kurang -> tarif dalam radius.
 *  - jarak > radius -> tarif zona bila tersedia, atau tarif dasar + tarif per km.
 *  - jarak > maksimum -> tidak diantar, tawarkan ambil di toko.
 */
function quoteForDistance(jarakKm, subtotalAfterPromo, settings, zona) {
  var s = mergeSettings(settings);
  var subtotal = Math.max(0, num(subtotalAfterPromo));
  var jarak = jarakKm === null || jarakKm === undefined || jarakKm === '' ? null : round2(jarakKm);
  if (jarak === null) {
    return {
      butuh_lokasi: true, ongkir: s.tarif_dalam_radius, gratis: false, jarak_km: null,
      kurang_belanja: Math.max(0, s.min_belanja_gratis_ongkir - subtotal),
      gratis_potensi: true, alasan: 'Lokasi belum dipilih.'
    };
  }
  if (jarak > s.maks_jarak_antar_km) {
    return {
      di_luar_area: true, ongkir: 0, gratis: false, jarak_km: jarak,
      kurang_belanja: 0, gratis_potensi: false,
      alasan: 'Jarak ' + jarak + ' km melebihi batas antar ' + s.maks_jarak_antar_km + ' km.'
    };
  }
  var within = jarak <= s.radius_gratis_km;
  var enough = subtotal >= s.min_belanja_gratis_ongkir;
  if (within && enough) {
    return {
      ongkir: 0, gratis: true, jarak_km: jarak, kurang_belanja: 0,
      gratis_potensi: true, alasan: 'Gratis ongkir: jarak ' + jarak + ' km dan belanja memenuhi minimum.'
    };
  }
  var tarif;
  if (jarak <= s.radius_gratis_km) {
    tarif = s.tarif_dalam_radius;
  } else if (zona && num(zona.tarif) > 0) {
    tarif = num(zona.tarif);
  } else {
    tarif = s.tarif_dalam_radius + Math.ceil(jarak - s.radius_gratis_km) * s.tarif_per_km;
  }
  return {
    ongkir: Math.round(tarif),
    gratis: false,
    jarak_km: jarak,
    kurang_belanja: within ? Math.max(0, s.min_belanja_gratis_ongkir - subtotal) : 0,
    gratis_potensi: within,
    alasan: within
      ? 'Belanja ' + formatRupiah(Math.max(0, s.min_belanja_gratis_ongkir - subtotal)) + ' lagi untuk gratis ongkir.'
      : 'Jarak ' + jarak + ' km, ongkir sesuai zona.'
  };
}

function quoteShipping(opts) {
  var o = opts || {};
  var settings = mergeSettings(o.settings);
  if (String(o.metode || '').toLowerCase() === 'ambil') {
    return {
      ongkir: 0, gratis: true, jarak_km: null, metode: 'ambil', gratis_potensi: false,
      kurang_belanja: 0, alasan: 'Ambil di toko, tidak ada ongkir.'
    };
  }
  var dist = o.jarak_km !== undefined && o.jarak_km !== null && o.jarak_km !== ''
    ? { jarak_km: round2(o.jarak_km), sumber: 'manual' }
    : distanceInfo({ lat: o.lat, lng: o.lng, zona: o.zona, settings: settings });
  var quote = quoteForDistance(dist.jarak_km, o.subtotal_setelah_promo, settings, o.zona);
  quote.metode = 'antar';
  quote.sumber_jarak = dist.sumber;
  quote.jarak_garis_km = dist.jarak_garis_km !== undefined ? dist.jarak_garis_km : null;
  return quote;
}

function voucherDiscount(voucher, subtotalAfterPromo) {
  if (!voucher) return 0;
  var subtotal = Math.max(0, num(subtotalAfterPromo));
  var nilai = num(voucher.nilai);
  var disc = String(voucher.tipe).toLowerCase() === 'persen'
    ? Math.round(subtotal * Math.min(Math.max(nilai, 0), 100) / 100)
    : Math.round(nilai);
  return Math.max(0, Math.min(subtotal, disc));
}

function validateVoucher(opts) {
  var o = opts || {};
  var v = o.voucher;
  var catalog = o.katalog || {};
  var subtotal = Math.max(0, num(o.subtotal_setelah_promo));
  var now = o.now || new Date();
  if (!v) return { ok: false, alasan: 'Voucher tidak ditemukan.' };
  if (String(v.status || 'tersedia').toLowerCase() !== 'tersedia') {
    return { ok: false, alasan: 'Voucher sudah pernah dipakai.' };
  }
  if (o.customerId && String(v.pelanggan_id) !== String(o.customerId)) {
    return { ok: false, alasan: 'Voucher ini milik pelanggan lain.' };
  }
  if (v.tgl_kedaluwarsa && !isActiveWindow('', v.tgl_kedaluwarsa, now)) {
    return { ok: false, alasan: 'Voucher sudah kedaluwarsa.' };
  }
  if (!isActiveWindow(catalog.mulai, catalog.selesai, now)) {
    return { ok: false, alasan: 'Voucher belum berlaku atau sudah berakhir.' };
  }
  var min = num(catalog.min_belanja !== undefined ? catalog.min_belanja : v.min_belanja);
  if (subtotal < min) {
    return {
      ok: false,
      alasan: 'Minimal belanja ' + formatRupiah(min) + ' untuk memakai voucher ini. Belanja Anda ' + formatRupiah(subtotal) + '.'
    };
  }
  return { ok: true, diskon: voucherDiscount(catalog, subtotal) };
}

function pointsFor(baseAmount, perRupiah) {
  var per = num(perRupiah) || 10000;
  return Math.max(0, Math.floor(Math.max(0, num(baseAmount)) / per));
}

function nextVoucherProgress(poin, katalog) {
  var balance = Math.max(0, num(poin));
  var list = (katalog || []).filter(function (v) { return v.aktif !== false; })
    .slice().sort(function (a, b) { return num(a.poin_dibutuhkan) - num(b.poin_dibutuhkan); });
  var next = null;
  for (var i = 0; i < list.length; i++) {
    if (num(list[i].poin_dibutuhkan) > balance) { next = list[i]; break; }
  }
  if (!next && list.length) next = list[list.length - 1];
  var need = next ? Math.max(0, num(next.poin_dibutuhkan) - balance) : 0;
  var target = next ? num(next.poin_dibutuhkan) : 0;
  return {
    next: next,
    kurang: need,
    target: target,
    persen: target ? Math.min(100, Math.round(balance / target * 100)) : 100
  };
}

function stockStatus(stok, lowStock) {
  var s = num(stok);
  var low = num(lowStock) || 10;
  if (s <= 0) return { label: 'Habis', key: 'habis', className: 'stock-out', text: 'Barang Habis' };
  if (s <= low) return { label: 'Menipis', key: 'menipis', className: 'stock-low', text: 'Sisa ' + s };
  return { label: 'Aman', key: 'aman', className: 'stock-ok', text: 'Sisa ' + s };
}

function stockHint(stok) {
  var s = num(stok);
  if (s <= 0) return 'Barang habis';
  if (s <= 5) return 'Tinggal ' + s + ', buruan!';
  return 'Sisa ' + s;
}

function isCancelStatus(status) {
  return String(status || '').toLowerCase() === 'dibatalkan' ||
    String(status || '').toLowerCase() === 'dikembalikan';
}

function canTransition(from, to) {
  if (isCancelStatus(to)) return !isCancelStatus(from);
  if (isCancelStatus(from)) return false;
  var a = STATUSES.indexOf(from);
  var b = STATUSES.indexOf(to);
  if (a === -1 || b === -1) return false;
  return b >= a;
}

function totals(opts) {
  var o = opts || {};
  var subtotal = 0;
  var diskonPromo = 0;
  (o.lines || []).forEach(function (line) {
    subtotal += num(line.harga_normal !== undefined ? line.harga_normal : line.harga) * num(line.jumlah);
    diskonPromo += num(line.diskon_promo) * num(line.jumlah);
  });
  var afterPromo = Math.max(0, subtotal - diskonPromo);
  var voucher = Math.max(0, Math.min(afterPromo, num(o.voucher_diskon)));
  var kode = Math.max(0, Math.min(afterPromo - voucher, num(o.kode_diskon)));
  var ongkir = Math.max(0, num(o.ongkir));
  return {
    subtotal: subtotal,
    diskon_promo: diskonPromo,
    subtotal_setelah_promo: afterPromo,
    voucher_diskon: voucher,
    kode_diskon: kode,
    ongkir: ongkir,
    total_bayar: Math.max(0, afterPromo - voucher - kode) + ongkir
  };
}

function freeShippingProgress(subtotal, settings) {
  var s = mergeSettings(settings);
  var sub = Math.max(0, num(subtotal));
  var min = s.min_belanja_gratis_ongkir;
  return {
    kurang: Math.max(0, min - sub),
    persen: min ? Math.min(100, Math.round(sub / min * 100)) : 100,
    memenuhi: sub >= min,
    minimum: min
  };
}

function formatRupiah(value) {
  var n = Math.round(num(value));
  var text = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-Rp ' : 'Rp ') + text;
}

function whatsappLink(phone, text) {
  var p = String(phone || '').replace(/[^\d]/g, '');
  if (p.indexOf('0') === 0) p = '62' + p.slice(1);
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(String(text || ''));
}

function validatePromoCode(opts) {
  var o = opts || {};
  var code = String(o.kode || '').trim().toUpperCase();
  if (!code) return { ok: false, alasan: 'Kode promo kosong.' };
  var list = o.daftar || [];
  var found = null;
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].kode || '').trim().toUpperCase() === code) { found = list[i]; break; }
  }
  if (!found) return { ok: false, alasan: 'Kode promo tidak dikenal.' };
  if (found.aktif === false || found.aktif === 'false') return { ok: false, alasan: 'Kode promo sudah tidak aktif.' };
  if (!isActiveWindow(found.mulai, found.selesai, o.now)) {
    return { ok: false, alasan: 'Kode promo belum berlaku atau sudah berakhir.' };
  }
  var subtotal = Math.max(0, num(o.subtotal_setelah_promo));
  var min = num(found.min_belanja);
  if (subtotal < min) {
    return { ok: false, alasan: 'Minimal belanja ' + formatRupiah(min) + ' untuk kode promo ini.' };
  }
  var kuota = num(found.kuota);
  var terpakai = num(found.terpakai);
  if (kuota > 0 && terpakai >= kuota) return { ok: false, alasan: 'Kuota kode promo sudah habis.' };
  var nilai = num(found.nilai);
  var diskon = String(found.tipe).toLowerCase() === 'persen'
    ? Math.round(subtotal * Math.min(Math.max(nilai, 0), 100) / 100)
    : Math.round(nilai);
  return {
    ok: true,
    diskon: Math.max(0, Math.min(subtotal, diskon)),
    kode_promo: found
  };
}

/**
 * Ringkas pergerakan stok satu hari dari stok_log.
 * Dipakai server dan mock agar angka "Masuk/Keluar" selalu rekonsiliasi.
 */
function stockDaySummary(logs, produkId, stokSekarang, tanggal) {
  var key = tanggal || dateKey(new Date());
  var masuk = 0;
  var keluar = 0;
  (logs || []).forEach(function (log) {
    if (String(log.produk_id) !== String(produkId)) return;
    if (dateKey(log.tanggal) !== key) return;
    var j = num(log.jumlah);
    if (String(log.jenis).toLowerCase() === 'masuk') masuk += j;
    else if (String(log.jenis).toLowerCase() === 'keluar') keluar += j;
  });
  var sisa = Math.max(0, num(stokSekarang));
  var awal = Math.max(0, sisa - masuk + keluar);
  return { stok_awal_hari: awal, masuk_hari: masuk, keluar_hari: keluar, sisa: sisa };
}

function storeOpen(settings, now) {
  var s = mergeSettings(settings);
  if (!s.toko_buka) {
    return { buka: false, pesan: 'Toko tutup. Pesanan diproses besok pukul ' + (s.jam_buka || '07.30') + ' WIB.' };
  }
  var d = now ? new Date(now) : new Date();
  var hm = Utilities.formatDate(d, CONFIG.TIMEZONE, 'HH:mm').split(':');
  var cur = (parseInt(hm[0], 10) || 0) * 60 + (parseInt(hm[1], 10) || 0);
  var parse = function (t) {
    var p = String(t || '00:00').replace('.', ':').split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  };
  var open = parse(s.jam_buka);
  var close = parse(s.jam_tutup);
  if (cur < open || cur >= close) {
    return { buka: false, pesan: 'Toko tutup. Pesanan diproses besok pukul ' + (s.jam_buka || '07.30') + ' WIB.' };
  }
  return { buka: true, pesan: '' };
}

/* ========================================================================== */
/*  STOK: LOG, HARIAN, DAN PAYLOAD LIVE                                       */
/* ========================================================================== */

function readStokLog() {
  return readTable('stok_log').map(function (log) {
    log.jumlah = toNum(log.jumlah);
    log.stok_sebelum = toNum(log.stok_sebelum);
    log.stok_sesudah = toNum(log.stok_sesudah);
    return log;
  });
}

function stockMove(produk, jenis, jumlah, keterangan, referensi, at) {
  var timestamp = at || nowIso();
  var before = num(produk.stok);
  var qty = Math.max(0, parseInt(jumlah, 10) || 0);
  var after = jenis === 'masuk' ? before + qty : Math.max(0, before - qty);
  produk.stok = after;
  produk.updated_at = timestamp;
  appendObject('stok_log', {
    id: makeLogId(),
    produk_id: produk.id,
    nama_produk: produk.nama_produk,
    jenis: jenis,
    jumlah: qty,
    keterangan: String(keterangan || ''),
    tanggal: timestamp,
    stok_sebelum: before,
    stok_sesudah: after,
    referensi: String(referensi || ''),
    created_at: timestamp
  });
  return {
    produk_id: produk.id,
    nama_produk: produk.nama_produk,
    jenis: jenis,
    jumlah: qty,
    stok_sebelum: before,
    stok_sesudah: after,
    tanggal: timestamp,
    keterangan: String(keterangan || ''),
    referensi: String(referensi || '')
  };
}

function persistProduct(p) {
  updateById('produk', 'id', p.id, {
    nama_produk: p.nama_produk,
    kategori_id: p.kategori_id,
    harga: p.harga,
    harga_beli: p.harga_beli,
    harga_reseller: p.harga_reseller,
    stok: p.stok,
    penjualan: p.penjualan,
    badge_status: p.badge_status,
    alias: p.alias,
    deskripsi: p.deskripsi,
    gambar: p.gambar,
    satuan: p.satuan,
    min_order: p.min_order,
    aktif: p.aktif,
    updated_at: p.updated_at || nowIso()
  });
}

function rebuildTodayDaily(products) {
  var today = dateKey(new Date());
  var logs = readStokLog();
  var rows = readTable('stok_harian');
  var map = {};
  rows.forEach(function (row) {
    if (String(row.tanggal) === today) map[String(row.produk_id)] = row;
  });
  (products || readProducts()).forEach(function (p) {
    var summary = stockDaySummary(logs, p.id, p.stok, today);
    var existing = map[String(p.id)];
    if (existing) {
      updateById('stok_harian', 'id', existing.id, {
        stok_awal_hari: summary.stok_awal_hari,
        masuk_hari: summary.masuk_hari,
        keluar_hari: summary.keluar_hari,
        sisa: summary.sisa,
        updated_at: nowIso()
      });
    } else {
      appendObject('stok_harian', {
        id: 'SH-' + today + '-' + p.id,
        tanggal: today,
        produk_id: p.id,
        stok_awal_hari: summary.stok_awal_hari,
        masuk_hari: summary.masuk_hari,
        keluar_hari: summary.keluar_hari,
        sisa: summary.sisa,
        updated_at: nowIso()
      });
    }
  });
}

function buildStokLivePayload(since) {
  var settings = getSettings();
  var today = dateKey(new Date());
  var products = readProducts();
  var logs = readStokLog();
  var daily = readTable('stok_harian');
  var sinceTime = since ? new Date(since).getTime() : 0;

  var rows = products.map(function (p) {
    var row = null;
    for (var i = 0; i < daily.length; i++) {
      if (String(daily[i].produk_id) === String(p.id) && String(daily[i].tanggal) === today) {
        row = daily[i];
        break;
      }
    }
    if (!row) row = stockDaySummary(logs, p.id, p.stok, today);
    var status = stockStatus(p.stok, settings.low_stock);
    return {
      id: p.id,
      nama: p.nama_produk,
      nama_produk: p.nama_produk,
      satuan: p.satuan,
      stok_awal_hari: num(row.stok_awal_hari),
      masuk_hari: num(row.masuk_hari),
      keluar_hari: num(row.keluar_hari),
      sisa: num(p.stok),
      status: status.label,
      stok_key: status.key,
      updated_at: p.updated_at || ''
    };
  });

  var aktivitas = logs.slice().sort(function (a, b) {
    return dateMs(b.tanggal) - dateMs(a.tanggal);
  }).filter(function (log) {
    return !sinceTime || dateMs(log.tanggal) > sinceTime;
  }).slice(0, 25).map(function (log) {
    return {
      id: log.id,
      produk_id: log.produk_id,
      nama_produk: log.nama_produk,
      jenis: log.jenis,
      jumlah: num(log.jumlah),
      sisa: num(log.stok_sesudah),
      keterangan: log.keterangan,
      referensi: log.referensi,
      tanggal: log.tanggal
    };
  });

  var berubah = rows.filter(function (r) {
    return !sinceTime || dateMs(r.updated_at) > sinceTime;
  }).map(function (r) { return r.id; });

  return {
    versi: num(getMeta('versi_stok', 1)),
    diperbarui_pada: getMeta('stok_diperbarui', nowIso()),
    tanggal: today,
    produk: rows,
    berubah: berubah,
    aktivitas: aktivitas,
    jumlah_produk: rows.length,
    low_stock: settings.low_stock,
    toko_buka: settings.toko_buka
  };
}

/* ========================================================================== */
/*  ENRICH PRODUK & PESANAN                                                   */
/* ========================================================================== */

function enrichProduct(p, promos, customer, now, settings) {
  var s = settings || getSettings();
  var price = priceFor(p, promos || readPromos(), customer, now);
  var stock = stockStatus(p.stok, s.low_stock);
  return Object.assign({}, p, price, {
    stok_status: stock.label,
    stok_key: stock.key,
    stok_class: stock.className,
    stok_hint: stockHint(p.stok),
    promo_badge: price.promo ? price.promo.badge : '',
    diskon_persen: price.harga_normal ? Math.round(price.total_diskon / price.harga_normal * 100) : 0
  });
}

function enrichOrder(order, ctx) {
  var context = ctx || buildOrderContext();
  var customer = context.customerMap[String(order.pelanggan_id)] || {};
  var rawItems = context.detailMap[String(order.nota_id)] || [];
  var items = rawItems.map(function (item) {
    var product = context.productMap[String(item.produk_id)] || {};
    var qty = num(item.jumlah);
    var price = num(item.harga_satuan);
    var normal = item.harga_normal !== undefined && item.harga_normal !== ''
      ? num(item.harga_normal)
      : (num(product.harga) || price);
    return {
      id: item.id || '',
      produk_id: String(item.produk_id || ''),
      nama_produk: item.nama_produk || product.nama_produk || '',
      gambar: product.gambar || '',
      satuan: product.satuan || 'pcs',
      jumlah: qty,
      harga_normal: normal,
      harga_satuan: price,
      diskon_promo: num(item.diskon_promo),
      subtotal: num(item.subtotal) || price * qty
    };
  });

  var out = Object.assign({}, order, {
    nota_id: String(order.nota_id || ''),
    request_id: String(order.request_id || ''),
    pelanggan_id: String(order.pelanggan_id || ''),
    ongkir: num(order.ongkir),
    ongkir_gratis: toBool(order.ongkir_gratis, false),
    jarak_km: order.jarak_km === '' || order.jarak_km === undefined ? null : num(order.jarak_km),
    kurang_belanja: num(order.kurang_belanja),
    gratis_potensi: toBool(order.gratis_potensi, false),
    subtotal: num(order.subtotal),
    diskon_promo: num(order.diskon_promo),
    diskon_reseller: num(order.diskon_reseller),
    subtotal_setelah_promo: num(order.subtotal_setelah_promo),
    voucher_diskon: num(order.voucher_diskon),
    diskon_kode: num(order.diskon_kode),
    total_bayar: num(order.total_bayar),
    poin_didapat: num(order.poin_didapat),
    poin_diberikan: toBool(order.poin_diberikan, false),
    poin_dibalikkan: toBool(order.poin_dibalikkan, false),
    stock_restored: toBool(order.stock_restored, false),
    toko_tutup: toBool(order.toko_tutup, false),
    is_new_customer: toBool(order.is_new_customer, false),
    nama_lengkap: customer.nama_lengkap || 'Pelanggan',
    telepon: customer.telepon || '',
    alamat: customer.alamat || '',
    kecamatan: customer.kecamatan || CONFIG.STORE.kecamatan,
    kelurahan: customer.kelurahan || CONFIG.STORE.kelurahan,
    tipe_pelanggan: customer.tipe || 'umum',
    items: items,
    item_count: items.reduce(function (sum, item) { return sum + num(item.jumlah); }, 0)
  });

  out.timeline = buildTimeline(out);
  return out;
}

function orderResult(order, ctx) {
  var context = ctx || buildOrderContext();
  var customer = context.customerMap[String(order.pelanggan_id)] || {};
  var details = context.detailMap[String(order.nota_id)] || [];
  var settings = getSettings();
  var ongkir = num(order.ongkir);
  var poin = num(order.poin_didapat);
  if (!poin && !toBool(order.poin_diberikan, false)) {
    poin = pointsFor(num(order.total_bayar) - ongkir, settings.poin_per_rupiah);
  }
  return {
    nota_id: order.nota_id,
    request_id: order.request_id,
    tanggal: order.created_at || order.tanggal,
    status: order.status,
    metode_kirim: order.metode_kirim,
    metode_bayar: order.metode_bayar,
    metode_asal: order.metode_asal || order.metode_bayar,
    bank_pilihan: order.bank_pilihan || '',
    ewallet_pilihan: order.ewallet_pilihan || '',
    sumber: order.sumber,
    subtotal: num(order.subtotal),
    diskon_promo: num(order.diskon_promo),
    diskon_reseller: num(order.diskon_reseller),
    subtotal_setelah_promo: num(order.subtotal_setelah_promo),
    voucher_kode: order.voucher_kode || '',
    voucher_diskon: num(order.voucher_diskon),
    kode_promo: order.kode_promo || '',
    diskon_kode: num(order.diskon_kode),
    ongkir: ongkir,
    ongkir_gratis: toBool(order.ongkir_gratis, false),
    jarak_km: order.jarak_km === '' || order.jarak_km === undefined ? null : num(order.jarak_km),
    kurang_belanja: num(order.kurang_belanja),
    gratis_potensi: toBool(order.gratis_potensi, false),
    total_bayar: num(order.total_bayar),
    poin_didapat: poin,
    estimasi_poin: poin,
    pembayaran_status: order.pembayaran_status,
    qr_payload: order.qr_payload,
    catatan: order.catatan,
    toko_tutup: toBool(order.toko_tutup, false),
    toko_pesan: order.toko_pesan || '',
    pelanggan: Object.assign({}, customer),
    items: details.map(function (item) {
      return {
        id: item.id || '',
        produk_id: item.produk_id,
        nama_produk: item.nama_produk,
        jumlah: num(item.jumlah),
        harga_normal: num(item.harga_normal),
        harga_satuan: num(item.harga_satuan),
        diskon_promo: num(item.diskon_promo),
        subtotal: num(item.subtotal)
      };
    }),
    is_new_customer: toBool(order.is_new_customer, false)
  };
}

/* ========================================================================== */
/*  ENTRY POINT GET                                                           */
/* ========================================================================== */

function doGet(e) {
  var params = (e && e.parameter) || {};
  try {
    var action = String(params.action || 'ping').toLowerCase();
    var data;

    if (action === 'ping') {
      data = {
        ok: true,
        mode: 'live',
        version: ENGINE_VERSION,
        server_time: new Date().toISOString(),
        timezone: CONFIG.TIMEZONE
      };
    } else if (action === 'bootstrap') {
      data = apiBootstrap();
    } else if (action === 'stok_live') {
      data = apiStokLive(params.since);
    } else if (action === 'track') {
      data = apiTrack(params.nota);
    } else if (action === 'profile') {
      data = apiProfile(params.phone);
    } else if (action === 'poin') {
      data = apiPoints(params.phone);
    } else if (action === 'admin') {
      requireAdmin(params.key);
      data = apiAdmin();
    } else if (action === 'daily_summary') {
      requireAdmin(params.key);
      data = buildDailySummary();
    } else {
      throw new Error('Aksi GET tidak dikenal: ' + action);
    }

    return jsonOutput({ ok: true, data: data });
  } catch (err) {
    console.error('doGet ' + (params.action || '') + ': ' + (err && err.stack ? err.stack : err));
    return jsonOutput({ ok: false, error: errorMessage(err), code: err && err.code ? err.code : undefined });
  }
}

/* ========================================================================== */
/*  ENTRY POINT POST                                                          */
/* ========================================================================== */

function doPost(e) {
  try {
    var body = parseBody(e);
    var action = String(body.action || '').toLowerCase();
    var data;

    if (action === 'checkout') {
      data = withLock(function () { return apiCheckout(body); });
    } else if (action === 'kasircheckout') {
      requireAdmin(body.key);
      data = withLock(function () { return apiKasirCheckout(body); });
    } else if (action === 'updateorderstatus') {
      requireAdmin(body.key);
      data = withLock(function () { return apiUpdateOrderStatus(body); });
    } else if (action === 'cancelorder') {
      requireAdmin(body.key);
      data = withLock(function () { return apiCancelOrder(body); });
    } else if (action === 'returnorder') {
      requireAdmin(body.key);
      data = withLock(function () { return apiReturnOrder(body); });
    } else if (action === 'saveproduct') {
      requireAdmin(body.key);
      data = withLock(function () { return apiSaveProduct(body); });
    } else if (action === 'deleteproduct') {
      requireAdmin(body.key);
      data = withLock(function () { return apiDeleteProduct(body); });
    } else if (action === 'stockmutation') {
      requireAdmin(body.key);
      data = withLock(function () { return apiStockMutation(body); });
    } else if (action === 'savepromo') {
      requireAdmin(body.key);
      data = withLock(function () { return apiSavePromo(body); });
    } else if (action === 'stoppromo') {
      requireAdmin(body.key);
      data = withLock(function () { return apiStopPromo(body); });
    } else if (action === 'deletepromo') {
      requireAdmin(body.key);
      data = withLock(function () { return apiDeletePromo(body); });
    } else if (action === 'savevoucherkatalog') {
      requireAdmin(body.key);
      data = withLock(function () { return apiSaveVoucherKatalog(body); });
    } else if (action === 'savesettings') {
      requireAdmin(body.key);
      data = withLock(function () { return apiSaveSettings(body); });
    } else if (action === 'savezona') {
      requireAdmin(body.key);
      data = withLock(function () { return apiSaveZona(body); });
    } else if (action === 'savekodepromo') {
      requireAdmin(body.key);
      data = withLock(function () { return apiSaveKodePromo(body); });
    } else if (action === 'stopkodepromo') {
      requireAdmin(body.key);
      data = withLock(function () { return apiStopKodePromo(body); });
    } else if (action === 'createbon') {
      requireAdmin(body.key);
      data = withLock(function () { return apiCreateBon(body); });
    } else if (action === 'paybon') {
      requireAdmin(body.key);
      data = withLock(function () { return apiPayBon(body); });
    } else if (action === 'markcustomertype') {
      requireAdmin(body.key);
      data = withLock(function () { return apiMarkCustomerType(body); });
    } else if (action === 'notifyalert') {
      requireAdmin(body.key);
      data = withLock(function () { return apiNotifyAlert(body); });
    } else if (action === 'deletealert') {
      requireAdmin(body.key);
      data = withLock(function () { return apiDeleteAlert(body); });
    } else if (action === 'backup') {
      requireAdmin(body.key);
      data = backupSpreadsheet();
    } else if (action === 'redeemvoucher') {
      data = withLock(function () { return apiRedeemVoucher(body); });
    } else if (action === 'saveroutine') {
      data = withLock(function () { return apiSaveRoutine(body); });
    } else if (action === 'deleteroutine') {
      data = withLock(function () { return apiDeleteRoutine(body); });
    } else if (action === 'subscribealert') {
      data = withLock(function () { return apiSubscribeAlert(body); });
    } else if (action === 'setup') {
      requireAdmin(body.key);
      data = withLock(function () { return migrate(); });
    } else {
      throw new Error('Aksi POST tidak dikenal: ' + (action || '(kosong)'));
    }

    return jsonOutput({ ok: true, data: data });
  } catch (err) {
    console.error('doPost: ' + (err && err.stack ? err.stack : err));
    return jsonOutput({ ok: false, error: errorMessage(err), code: err && err.code ? err.code : undefined });
  }
}

/* ========================================================================== */
/*  API PUBLIK: KATALOG, STOK, PESANAN, PROFIL                                */
/* ========================================================================== */

function apiBootstrap() {
  requireSetupQuiet();
  var cached = cacheGet(CACHE_KEYS.bootstrap);
  if (cached) return cached;

  var settings = getSettings();
  var now = new Date();
  var kategori = getKategori();
  var promos = readPromos();
  var products = attachKategori(readProducts().filter(function (p) {
    return p.aktif !== false;
  }), kategori).map(function (p) {
    return enrichProduct(p, promos, null, now, settings);
  });
  var openInfo = storeOpen(settings, now);

  var payload = {
    produk: products,
    produk_promo: activePromoProducts(products, promos, null, now),
    kategori: kategori,
    promo: promos.filter(function (p) {
      return p.aktif !== false && isActiveWindow(p.mulai, p.selesai, now);
    }),
    zona: readZones().filter(function (z) { return z.aktif !== false; }),
    voucher_katalog: readVoucherCatalog().filter(function (v) { return v.aktif !== false; }),
    kode_promo: readKodePromo().filter(function (k) {
      return k.aktif !== false &&
        isActiveWindow(k.mulai, k.selesai, now) &&
        !(num(k.kuota) > 0 && num(k.terpakai) >= num(k.kuota));
    }),
    pengaturan: settings,
    meta: {
      mode: 'live',
      low_stock_threshold: settings.low_stock,
      server_time: nowIso(),
      store: CONFIG.STORE,
      versi_stok: num(getMeta('versi_stok', 1)),
      stok_diperbarui: getMeta('stok_diperbarui', nowIso()),
      toko_buka: openInfo.buka,
      toko_pesan: openInfo.pesan,
      backup_terakhir: getMeta('backup_terakhir', '')
    }
  };

  cachePut(CACHE_KEYS.bootstrap, payload, CONFIG.CACHE_BOOTSTRAP_SECONDS);
  return payload;
}

function apiStokLive(since) {
  requireSetupQuiet();
  if (!since) {
    var cached = cacheGet(CACHE_KEYS.stock);
    if (cached) return cached;
  }
  var payload = buildStokLivePayload(since);
  if (!since) cachePut(CACHE_KEYS.stock, payload, CONFIG.CACHE_STOCK_SECONDS);
  return payload;
}

function apiTrack(nota) {
  var needle = String(nota || '').trim().toLowerCase();
  if (!needle) throw new Error('Nomor pesanan wajib diisi.');

  var orders = readTable('pesanan');
  var order = null;
  for (var i = 0; i < orders.length; i++) {
    if (String(orders[i].nota_id || '').trim().toLowerCase() === needle) {
      order = orders[i];
      break;
    }
  }
  if (!order) throw new Error('Nomor pesanan tidak ditemukan. Periksa kembali nota Anda.');

  return { order: enrichOrder(order) };
}

function ownedVouchers(customerId, catalog) {
  var cats = catalog || readVoucherCatalog();
  var map = {};
  cats.forEach(function (v) { map[String(v.id)] = v; });
  return readVoucherCustomers().filter(function (v) {
    return String(v.pelanggan_id) === String(customerId);
  }).map(function (v) {
    var cat = map[String(v.katalog_id)] || {};
    var expired = v.tgl_kedaluwarsa && !isActiveWindow('', v.tgl_kedaluwarsa, new Date());
    return Object.assign({}, v, {
      nama: cat.nama || 'Voucher',
      nilai: num(cat.nilai),
      tipe: cat.tipe || 'nominal',
      min_belanja: num(cat.min_belanja),
      masa_berlaku_hari: num(cat.masa_berlaku_hari),
      status_efektif: expired && String(v.status).toLowerCase() === 'tersedia' ? 'kedaluwarsa' : v.status,
      berakhir: v.tgl_kedaluwarsa ? daysLeftLabel(v.tgl_kedaluwarsa) : ''
    });
  }).sort(function (a, b) {
    if (a.status_efektif === b.status_efektif) return dateMs(b.tgl_tukar) - dateMs(a.tgl_tukar);
    return a.status_efektif === 'tersedia' ? -1 : 1;
  });
}

function apiProfile(phone) {
  var normalized = normalizePhone(phone);
  if (!normalized) return { pelanggan: null, pesanan: [], voucher: [], poin_log: [], rutinitas: [], alert: [] };

  var customers = readCustomers();
  var customer = findCustomerByPhone(customers, normalized);
  if (!customer) return { pelanggan: null, pesanan: [], voucher: [], poin_log: [], rutinitas: [], alert: [] };

  var ctx = buildOrderContext();
  ctx.customers = customers;
  customers.forEach(function (c) { ctx.customerMap[String(c.id)] = c; });

  var orders = readTable('pesanan')
    .filter(function (o) { return String(o.pelanggan_id) === String(customer.id); })
    .sort(function (a, b) { return dateMs(b.tanggal) - dateMs(a.tanggal); })
    .map(function (o) { return enrichOrder(o, ctx); });

  return {
    pelanggan: customer,
    pesanan: orders,
    voucher: ownedVouchers(customer.id),
    poin_log: readPoinLog().filter(function (l) {
      return String(l.pelanggan_id) === String(customer.id);
    }).sort(function (a, b) { return dateMs(b.tanggal) - dateMs(a.tanggal); }),
    rutinitas: readRoutines().filter(function (r) {
      return String(r.pelanggan_id) === String(customer.id);
    }),
    alert: readAlerts().filter(function (a) {
      return String(a.pelanggan_id) === String(customer.id);
    })
  };
}

function apiPoints(phone) {
  var normalized = normalizePhone(phone);
  var catalog = readVoucherCatalog().filter(function (v) { return v.aktif !== false; });
  var customers = readCustomers();
  var customer = findCustomerByPhone(customers, normalized);
  if (!customer) {
    return {
      pelanggan: null, poin: 0, katalog: catalog, voucher: [], poin_log: [],
      progress: nextVoucherProgress(0, catalog)
    };
  }
  var poin = num(customer.poin);
  return {
    pelanggan: customer,
    poin: poin,
    katalog: catalog,
    voucher: ownedVouchers(customer.id, catalog),
    poin_log: readPoinLog().filter(function (l) {
      return String(l.pelanggan_id) === String(customer.id);
    }).sort(function (a, b) { return dateMs(b.tanggal) - dateMs(a.tanggal); }),
    progress: nextVoucherProgress(poin, catalog)
  };
}

/* ========================================================================== */
/*  VOUCHER, POIN, RUTINITAS, DAN PENGINGAT STOK                              */
/* ========================================================================== */

function apiRedeemVoucher(body) {
  var payload = body || {};
  var customers = readCustomers();
  var customer = findCustomerByPhone(customers, payload.telepon);
  if (!customer) throw new Error('Isi nama dan nomor telepon di halaman Akun terlebih dahulu.');

  var katalogList = readVoucherCatalog();
  var katalog = null;
  for (var i = 0; i < katalogList.length; i++) {
    if (String(katalogList[i].id) === String(payload.katalog_id) && katalogList[i].aktif !== false) {
      katalog = katalogList[i];
      break;
    }
  }
  if (!katalog) throw new Error('Voucher tidak tersedia.');

  var biaya = num(katalog.poin_dibutuhkan);
  var poin = num(customer.poin);
  if (poin < biaya) {
    throw new Error('Poin belum cukup. Butuh ' + (biaya - poin) + ' poin lagi.');
  }

  var before = poin;
  customer.poin = poin - biaya;
  customer.updated_at = nowIso();
  updateById('pelanggan', 'id', customer.id, {
    poin: customer.poin,
    updated_at: customer.updated_at
  });

  var now = new Date();
  var kode = 'VG-' + now.getTime().toString(36).toUpperCase().slice(-6) + '-' + Math.floor(100 + Math.random() * 900);
  var existingCodes = {};
  readVoucherCustomers().forEach(function (v) { existingCodes[v.kode] = true; });
  while (existingCodes[kode]) {
    kode = 'VG-' + now.getTime().toString(36).toUpperCase().slice(-6) + '-' + Math.floor(100 + Math.random() * 900);
  }
  var expiredAt = new Date(now.getTime() + num(katalog.masa_berlaku_hari || 30) * 86400000).toISOString();
  appendObject('voucher_pelanggan', {
    id: kode,
    kode: kode,
    pelanggan_id: customer.id,
    katalog_id: katalog.id,
    status: 'tersedia',
    tgl_tukar: now.toISOString(),
    tgl_kedaluwarsa: expiredAt,
    nota_pakai: '',
    created_at: now.toISOString(),
    updated_at: now.toISOString()
  });

  appendObject('poin_log', {
    id: 'PL-' + now.getTime().toString(36).toUpperCase(),
    pelanggan_id: customer.id,
    jenis: 'keluar',
    jumlah: biaya,
    saldo_sebelum: before,
    saldo_sesudah: customer.poin,
    keterangan: 'Tukar ' + katalog.nama,
    referensi: kode,
    tanggal: now.toISOString()
  });

  invalidateCache();
  var voucher = ownedVouchers(customer.id, katalogList).filter(function (v) {
    return v.kode === kode;
  })[0];
  return {
    voucher: voucher,
    pelanggan: customer,
    poin: customer.poin,
    katalog: katalog
  };
}

function apiSaveRoutine(body) {
  var payload = body || {};
  var customer = findCustomerByPhone(readCustomers(), payload.telepon);
  if (!customer) throw new Error('Isi profil Anda terlebih dahulu agar belanja rutin tersimpan.');

  var products = readProducts().filter(function (p) { return p.aktif !== false; });
  var items = (payload.items || []).map(function (it) {
    return {
      produk_id: String(it.produk_id),
      jumlah: Math.max(1, parseInt(it.jumlah, 10) || 1)
    };
  }).filter(function (it) {
    return products.some(function (p) { return String(p.id) === it.produk_id; });
  });
  if (!items.length) throw new Error('Keranjang kosong, tidak ada yang bisa disimpan.');

  var nama = cleanText(payload.nama || 'Belanja Rutin', 60) || 'Belanja Rutin';
  var timestamp = nowIso();
  var routines = readRoutines();
  var routine = null;
  if (payload.id) {
    for (var i = 0; i < routines.length; i++) {
      if (String(routines[i].id) === String(payload.id) &&
          String(routines[i].pelanggan_id) === String(customer.id)) {
        routine = routines[i];
        break;
      }
    }
  }
  if (routine) {
    updateById('rutinitas', 'id', routine.id, {
      nama: nama,
      items_json: JSON.stringify(items),
      updated_at: timestamp
    });
    routine.nama = nama;
    routine.items = items;
    routine.updated_at = timestamp;
  } else {
    routine = {
      id: 'RT-' + Date.now().toString(36).toUpperCase(),
      pelanggan_id: customer.id,
      nama: nama,
      items: items,
      created_at: timestamp,
      updated_at: timestamp
    };
    appendObject('rutinitas', {
      id: routine.id,
      pelanggan_id: routine.pelanggan_id,
      nama: nama,
      items_json: JSON.stringify(items),
      created_at: timestamp,
      updated_at: timestamp
    });
  }
  invalidateCache();
  return routine;
}

function apiDeleteRoutine(body) {
  var payload = body || {};
  var customer = findCustomerByPhone(readCustomers(), payload.telepon);
  if (!customer) throw new Error('Profil tidak ditemukan.');
  var routines = readRoutines();
  for (var i = 0; i < routines.length; i++) {
    if (String(routines[i].id) === String(payload.id) &&
        String(routines[i].pelanggan_id) === String(customer.id)) {
      deleteById('rutinitas', 'id', routines[i].id);
      invalidateCache();
      return { id: payload.id };
    }
  }
  throw new Error('Daftar belanja rutin tidak ditemukan.');
}

function apiSubscribeAlert(body) {
  var payload = body || {};
  var products = readProducts();
  var produk = null;
  for (var i = 0; i < products.length; i++) {
    if (String(products[i].id) === String(payload.produk_id)) { produk = products[i]; break; }
  }
  if (!produk) throw new Error('Produk tidak ditemukan.');
  var telepon = normalizePhone(payload.telepon);
  if (!phoneOk(telepon)) throw new Error('Nomor WhatsApp belum valid.');

  var alerts = readAlerts();
  var alert = null;
  for (var j = 0; j < alerts.length; j++) {
    if (String(alerts[j].produk_id) === String(produk.id) && normalizePhone(alerts[j].telepon) === telepon) {
      alert = alerts[j];
      break;
    }
  }
  var timestamp = nowIso();
  var customer = findCustomerByPhone(readCustomers(), telepon);
  var status = num(produk.stok) > 0 ? 'tersedia' : 'menunggu';
  if (!alert) {
    alert = {
      id: nextId('AL', 'stok_alert', 'id', 2),
      pelanggan_id: customer ? customer.id : '',
      produk_id: produk.id,
      telepon: telepon,
      nama: cleanText(payload.nama || 'Pelanggan', 80) || 'Pelanggan',
      status: status,
      created_at: timestamp,
      updated_at: timestamp
    };
    appendObject('stok_alert', alert);
  } else {
    alert.status = status;
    alert.updated_at = timestamp;
    updateById('stok_alert', 'id', alert.id, { status: status, updated_at: timestamp });
  }
  invalidateCache();
  return { alert: alert, produk: produk };
}

/* ========================================================================== */
/*  CHECKOUT (DIHITUNG ULANG DI SERVER)                                       */
/* ========================================================================== */

function throwCoded(message, code) {
  var err = new Error(message);
  err.code = code;
  throw err;
}

function validateCheckoutLines(products, promos, customer, payload, now) {
  var rawItems = payload.items || [];
  if (!rawItems.length) throw new Error('Keranjang belanja masih kosong.');
  if (rawItems.length > CONFIG.MAX_LINES) throw new Error('Terlalu banyak jenis barang dalam satu pesanan.');

  var grouped = {};
  rawItems.forEach(function (it) {
    var id = String(it.produk_id || '');
    var qty = Math.max(1, parseInt(it.jumlah, 10) || 1);
    if (!id) return;
    grouped[id] = (grouped[id] || 0) + qty;
  });
  var ids = Object.keys(grouped);
  if (!ids.length) throw new Error('Keranjang belanja masih kosong.');

  var subtotal = 0;
  var diskonPromo = 0;
  var diskonReseller = 0;
  var lines = [];

  ids.forEach(function (id) {
    var p = null;
    for (var i = 0; i < products.length; i++) {
      if (String(products[i].id) === id) { p = products[i]; break; }
    }
    if (!p || p.aktif === false) throw new Error('Salah satu produk tidak lagi tersedia.');
    var qty = grouped[id];
    if (qty > CONFIG.MAX_QTY_PER_LINE) throw new Error('Jumlah "' + p.nama_produk + '" melebihi batas ' + CONFIG.MAX_QTY_PER_LINE + '.');
    if (num(p.stok) < qty) {
      throw new Error('Stok "' + p.nama_produk + '" tidak cukup. Tersisa ' + num(p.stok) + ' ' + (p.satuan || 'pcs') + '.');
    }
    var price = priceFor(p, promos, customer, now);
    subtotal += price.harga_normal * qty;
    diskonPromo += price.total_diskon * qty;
    diskonReseller += price.diskon_reseller * qty;
    lines.push({
      produk_id: p.id,
      nama_produk: p.nama_produk,
      gambar: p.gambar,
      jumlah: qty,
      satuan: p.satuan,
      harga_normal: price.harga_normal,
      harga_satuan: price.harga_efektif,
      harga_reseller: price.harga_reseller,
      diskon_promo: price.total_diskon,
      diskon_reseller: price.diskon_reseller,
      promo_id: price.promo ? price.promo.id : '',
      promo_badge: price.promo ? price.promo.badge : '',
      subtotal: price.harga_efektif * qty
    });
  });

  return { lines: lines, subtotal: subtotal, diskonPromo: diskonPromo, diskonReseller: diskonReseller };
}

function resolveCheckoutShipping(zones, settings, payload, customer, afterPromo) {
  var metode = String(payload.metode_kirim || '').toLowerCase() === 'ambil' ? 'ambil' : 'antar';
  if (metode === 'ambil') {
    return {
      metode: 'ambil', ongkir: 0, gratis: true, jarak_km: null, kurang_belanja: 0,
      gratis_potensi: false, alasan: 'Ambil di toko, tidak ada ongkir.', sumber: 'ambil', zona: null
    };
  }
  var zona = findZone(zones, payload, customer);
  var jarak = null;
  var sumber = '';
  if (payload.lat !== undefined && payload.lat !== null && payload.lat !== '' &&
      payload.lng !== undefined && payload.lng !== null && payload.lng !== '') {
    var dist = distanceInfo({ lat: payload.lat, lng: payload.lng, settings: settings });
    jarak = dist.jarak_km;
    sumber = 'koordinat';
  }
  if (jarak === null && zona) {
    jarak = num(zona.jarak_km);
    sumber = 'zona';
  }
  if (jarak === null) {
    throwCoded('Lokasi antar belum diketahui. Gunakan "Gunakan Lokasi Saya" atau pilih kelurahan.', 'LOKASI_KOSONG');
  }
  var quote = quoteForDistance(jarak, afterPromo, settings, zona);
  if (quote.di_luar_area) {
    throwCoded('Maaf, jarak ' + jarak + ' km di luar area antar (' + settings.maks_jarak_antar_km +
      ' km). Silakan pilih "Ambil di Toko" agar tetap bisa belanja.', 'DI_LUAR_AREA');
  }
  return {
    metode: 'antar',
    ongkir: quote.ongkir,
    gratis: quote.gratis,
    jarak_km: quote.jarak_km,
    kurang_belanja: quote.kurang_belanja,
    gratis_potensi: quote.gratis_potensi,
    alasan: quote.alasan,
    sumber: sumber,
    zona: zona
  };
}

function applyCheckoutVoucher(voucherCustomers, catalogList, payload, customer, afterPromo) {
  var kode = String(payload.voucher_kode || '').trim().toUpperCase();
  if (!kode) return { diskon: 0, voucher: null, katalog: null };
  var voucher = null;
  for (var i = 0; i < voucherCustomers.length; i++) {
    if (String(voucherCustomers[i].kode || '').toUpperCase() === kode) {
      voucher = voucherCustomers[i];
      break;
    }
  }
  if (!voucher) throw new Error('Kode voucher tidak ditemukan.');
  var katalog = null;
  for (var j = 0; j < catalogList.length; j++) {
    if (String(catalogList[j].id) === String(voucher.katalog_id)) { katalog = catalogList[j]; break; }
  }
  katalog = katalog || {};
  var check = validateVoucher({
    voucher: voucher,
    katalog: katalog,
    subtotal_setelah_promo: afterPromo,
    customerId: customer.id,
    now: new Date()
  });
  if (!check.ok) throw new Error(check.alasan);
  return { diskon: check.diskon, voucher: voucher, katalog: katalog };
}

function applyCheckoutKode(payload, afterPromo, voucherDiskon, kodeList) {
  var kode = String(payload.kode_promo || '').trim().toUpperCase();
  if (!kode) return { diskon: 0, kode: null };
  var check = validatePromoCode({
    kode: kode,
    daftar: kodeList,
    subtotal_setelah_promo: afterPromo,
    now: new Date()
  });
  if (!check.ok) throw new Error(check.alasan);
  return {
    diskon: Math.max(0, Math.min(afterPromo - voucherDiskon, check.diskon)),
    kode: check.kode_promo
  };
}

function awardPoints(orderRow, customer, settings) {
  if (!orderRow || toBool(orderRow.poin_diberikan, false) || isCancelStatus(orderRow.status)) return 0;
  if (!customer) return 0;
  var base = Math.max(0, num(orderRow.total_bayar) - num(orderRow.ongkir));
  var poin = pointsFor(base, settings.poin_per_rupiah);
  var before = num(customer.poin);
  customer.poin = before + poin;
  customer.updated_at = nowIso();
  orderRow.poin_didapat = poin;
  orderRow.poin_diberikan = true;
  updateById('pelanggan', 'id', customer.id, {
    poin: customer.poin,
    updated_at: customer.updated_at
  });
  updateById('pesanan', 'nota_id', orderRow.nota_id, {
    poin_didapat: poin,
    poin_diberikan: true
  });
  if (poin > 0) {
    appendObject('poin_log', {
      id: 'PL-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 99),
      pelanggan_id: customer.id,
      jenis: 'masuk',
      jumlah: poin,
      saldo_sebelum: before,
      saldo_sesudah: customer.poin,
      keterangan: 'Poin pesanan ' + orderRow.nota_id,
      referensi: orderRow.nota_id,
      tanggal: nowIso()
    });
  }
  return poin;
}

function reversePoints(orderRow, customer) {
  if (!orderRow || !toBool(orderRow.poin_diberikan, false) || toBool(orderRow.poin_dibalikkan, false)) return 0;
  if (!customer) return 0;
  var poin = num(orderRow.poin_didapat);
  var before = num(customer.poin);
  var potong = Math.min(before, poin);
  customer.poin = before - potong;
  customer.updated_at = nowIso();
  orderRow.poin_dibalikkan = true;
  updateById('pelanggan', 'id', customer.id, {
    poin: customer.poin,
    updated_at: customer.updated_at
  });
  updateById('pesanan', 'nota_id', orderRow.nota_id, { poin_dibalikkan: true });
  if (potong > 0) {
    appendObject('poin_log', {
      id: 'PL-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 99),
      pelanggan_id: customer.id,
      jenis: 'keluar',
      jumlah: potong,
      saldo_sebelum: before,
      saldo_sesudah: customer.poin,
      keterangan: 'Pembatalan poin ' + orderRow.nota_id,
      referensi: orderRow.nota_id,
      tanggal: nowIso()
    });
  }
  return potong;
}

function restoreOrderStock(orderRow, products) {
  if (!orderRow || toBool(orderRow.stock_restored, false)) return 0;
  var details = readTable('pesanan_detail').filter(function (d) {
    return String(d.nota_id) === String(orderRow.nota_id);
  });
  details.forEach(function (d) {
    var p = null;
    for (var i = 0; i < products.length; i++) {
      if (String(products[i].id) === String(d.produk_id)) { p = products[i]; break; }
    }
    if (p) {
      stockMove(p, 'masuk', num(d.jumlah), 'Pengembalian stok ' + orderRow.nota_id, orderRow.nota_id);
      persistProduct(p);
    }
  });
  orderRow.stock_restored = true;
  updateById('pesanan', 'nota_id', orderRow.nota_id, { stock_restored: true });
  return details.length;
}

function restoreOrderVoucher(orderRow) {
  if (!orderRow || !orderRow.voucher_kode) return;
  var vouchers = readVoucherCustomers();
  for (var i = 0; i < vouchers.length; i++) {
    if (String(vouchers[i].kode) === String(orderRow.voucher_kode) &&
        String(vouchers[i].status).toLowerCase() === 'terpakai') {
      updateById('voucher_pelanggan', 'id', vouchers[i].id, {
        status: 'tersedia',
        nota_pakai: '',
        updated_at: nowIso()
      });
      break;
    }
  }
}

function apiCheckout(body) {
  var input = body || {};
  requireSetupQuiet();

  if (input.request_id) {
    var existingOrders = readTable('pesanan');
    for (var e = 0; e < existingOrders.length; e++) {
      if (String(existingOrders[e].request_id) === String(input.request_id)) {
        var existingResult = orderResult(existingOrders[e]);
        var existingShip = {
          kurang_belanja: num(existingOrders[e].kurang_belanja),
          gratis_potensi: toBool(existingOrders[e].gratis_potensi, false),
          alasan: ''
        };
        existingResult.kurang_belanja = existingShip.kurang_belanja;
        existingResult.gratis_potensi = existingShip.gratis_potensi;
        return existingResult;
      }
    }
  }

  var settings = getSettings();
  var isKasir = String(input.sumber || '').toLowerCase() === 'kasir';
  var customerData = input.pelanggan || {};
  var nama = cleanText(customerData.nama_lengkap || '', 120);
  var telepon = normalizePhone(customerData.telepon || '');
  var isWalkin = isKasir && !phoneOk(telepon);
  if (!nama) {
    if (isWalkin) nama = 'Pelanggan Umum';
    else throw new Error('Nama pelanggan wajib diisi.');
  }
  if (!isKasir && !phoneOk(telepon)) throw new Error('Nomor WhatsApp belum valid. Contoh: 081234567890.');
  var metodeKirim = String(input.metode_kirim || '').toLowerCase() === 'ambil' ? 'ambil' : 'antar';
  if (!isKasir && metodeKirim === 'antar' && !String(customerData.alamat || '').trim()) {
    throw new Error('Alamat pengiriman wajib diisi untuk pesanan antar.');
  }

  var customers = readCustomers();
  var customer = findCustomerByPhone(customers, telepon);
  if (isWalkin && !customer) customer = findWalkinCustomer(customers, nama, telepon);
  var isNew = false;
  var timestamp = nowIso();
  if (!customer) {
    isNew = !isWalkin;
    customer = {
      id: nextId('C', 'pelanggan', 'id', 3),
      nama_lengkap: nama,
      telepon: telepon,
      alamat: cleanText(customerData.alamat || '', 300) || 'Ambil di toko',
      kecamatan: cleanText(customerData.kecamatan || CONFIG.STORE.kecamatan, 80),
      kelurahan: cleanText(customerData.kelurahan || CONFIG.STORE.kelurahan, 80),
      kota: CONFIG.STORE.kota,
      tipe: 'umum',
      poin: 0,
      total_belanja: 0,
      created_at: timestamp,
      updated_at: timestamp
    };
    appendObject('pelanggan', customer);
    customers.push(customer);
  } else {
    customer.nama_lengkap = nama || customer.nama_lengkap;
    if (telepon) customer.telepon = telepon;
    if (String(customerData.alamat || '').trim()) customer.alamat = cleanText(customerData.alamat, 300);
    if (customerData.kecamatan) customer.kecamatan = cleanText(customerData.kecamatan, 80);
    if (customerData.kelurahan) customer.kelurahan = cleanText(customerData.kelurahan, 80);
    customer.updated_at = timestamp;
  }

  var products = readProducts();
  var promos = readPromos();
  var zones = readZones();
  var voucherCustomers = readVoucherCustomers();
  var catalogList = readVoucherCatalog();
  var kodeList = readKodePromo();
  var now = new Date();

  var parsed = validateCheckoutLines(products, promos, customer, input, now);
  var afterPromo = Math.max(0, parsed.subtotal - parsed.diskonPromo);
  var ship = resolveCheckoutShipping(zones, settings, input, customer, afterPromo);
  var voucher = applyCheckoutVoucher(voucherCustomers, catalogList, input, customer, afterPromo);
  var kodePromo = applyCheckoutKode(input, afterPromo, voucher.diskon, kodeList);
  var money = totals({
    lines: parsed.lines,
    voucher_diskon: voucher.diskon,
    kode_diskon: kodePromo.diskon,
    ongkir: ship.ongkir
  });

  var nota = makeNota(now);
  var open = storeOpen(settings, now);
  var payment = resolvePayment(input.metode_bayar, input.bank_pilihan, input.ewallet_pilihan, isKasir);
  var metodeBayar = payment.metode;
  var status = isKasir ? 'Tiba di Lokasi' : 'Diterima';
  var orderRow = {
    nota_id: nota,
    request_id: input.request_id || ('REQ-' + now.getTime().toString(36).toUpperCase()),
    pelanggan_id: customer.id,
    tanggal: timestamp,
    status: status,
    metode_kirim: ship.metode,
    metode_bayar: metodeBayar,
    metode_asal: payment.asal,
    bank_pilihan: payment.bank,
    ewallet_pilihan: payment.wallet,
    sumber: isKasir ? 'kasir' : 'online',
    ongkir: money.ongkir,
    ongkir_gratis: !!ship.gratis,
    jarak_km: ship.jarak_km === null ? '' : ship.jarak_km,
    zona_id: ship.zona ? ship.zona.id : '',
    kurang_belanja: ship.kurang_belanja || 0,
    gratis_potensi: !!ship.gratis_potensi,
    subtotal: money.subtotal,
    diskon_promo: money.diskon_promo,
    diskon_reseller: parsed.diskonReseller,
    subtotal_setelah_promo: money.subtotal_setelah_promo,
    voucher_kode: voucher.voucher ? voucher.voucher.kode : '',
    voucher_diskon: money.voucher_diskon,
    kode_promo: kodePromo.kode ? kodePromo.kode.kode : '',
    diskon_kode: money.kode_diskon,
    total_bayar: money.total_bayar,
    poin_didapat: 0,
    poin_diberikan: false,
    poin_dibalikkan: false,
    stock_restored: false,
    toko_tutup: !open.buka,
    toko_pesan: open.buka ? '' : open.pesan,
    catatan: cleanText(input.catatan || '', 500),
    pembayaran_status: paymentStatusLabel(payment, isKasir),
    qr_payload: !isKasir && metodeBayar === 'qris'
      ? ('QRIS.SIMULASI|' + (input.store_nama || CONFIG.STORE.nama) + '|' + nota + '|' + money.total_bayar + '|' + now.getTime())
      : '',
    diterima_at: timestamp,
    dikemas_at: isKasir ? timestamp : '',
    dikirim_at: isKasir ? timestamp : '',
    tiba_at: isKasir ? timestamp : '',
    is_new_customer: isNew,
    alasan_batal: '',
    created_at: timestamp,
    updated_at: timestamp
  };

  appendObject('pesanan', orderRow);

  parsed.lines.forEach(function (line, index) {
    appendObject('pesanan_detail', {
      id: 'DTL-' + nota + '-' + index,
      nota_id: nota,
      pelanggan_id: customer.id,
      produk_id: line.produk_id,
      nama_produk: line.nama_produk,
      jumlah: line.jumlah,
      harga_normal: line.harga_normal,
      harga_satuan: line.harga_satuan,
      diskon_promo: line.diskon_promo,
      subtotal: line.subtotal,
      created_at: timestamp
    });
    var p = null;
    for (var i = 0; i < products.length; i++) {
      if (String(products[i].id) === String(line.produk_id)) { p = products[i]; break; }
    }
    if (p) {
      stockMove(p, 'keluar', line.jumlah, 'Penjualan ' + (isKasir ? 'kasir ' : 'online ') + nota, nota, timestamp);
      p.penjualan = num(p.penjualan) + line.jumlah;
      persistProduct(p);
    }
  });

  if (voucher.voucher) {
    updateById('voucher_pelanggan', 'id', voucher.voucher.id, {
      status: 'terpakai',
      nota_pakai: nota,
      updated_at: timestamp
    });
  }
  if (kodePromo.kode) {
    updateById('kode_promo', 'id', kodePromo.kode.id, {
      terpakai: num(kodePromo.kode.terpakai) + 1,
      updated_at: timestamp
    });
  }

  customer.total_belanja = num(customer.total_belanja) + money.total_bayar;
  customer.updated_at = timestamp;
  updateById('pelanggan', 'id', customer.id, {
    nama_lengkap: customer.nama_lengkap,
    telepon: customer.telepon,
    alamat: customer.alamat,
    kecamatan: customer.kecamatan,
    kelurahan: customer.kelurahan,
    total_belanja: customer.total_belanja,
    updated_at: timestamp
  });

  if (isKasir && phoneOk(telepon)) awardPoints(orderRow, customer, settings);

  appendObject('transaksi', {
    id: 'TRX-' + now.getTime().toString(36).toUpperCase(),
    nota_id: nota,
    tanggal: timestamp,
    total_bayar: money.total_bayar,
    status: status,
    metode_bayar: metodeBayar,
    metode_asal: payment.asal,
    metode_kirim: ship.metode,
    ongkir: money.ongkir,
    created_at: timestamp
  });

  bumpStockMeta(timestamp);
  rebuildTodayDaily(products);
  invalidateStockCache();

  var result = orderResult(orderRow);
  result.kurang_belanja = ship.kurang_belanja || 0;
  result.gratis_potensi = !!ship.gratis_potensi;
  result.alasan_ongkir = ship.alasan || '';
  result.sumber_jarak = ship.sumber;
  return result;
}

function apiKasirCheckout(body) {
  var input = Object.assign({}, body || {}, {
    sumber: 'kasir',
    metode_kirim: 'ambil',
    request_id: (body && body.request_id) || ('KASIR-' + Date.now().toString(36).toUpperCase())
  });
  return apiCheckout(input);
}

function apiUpdateOrderStatus(body) {
  var payload = body || {};
  var nota = String(payload.nota_id || '').trim();
  var target = String(payload.status || '').trim();
  if (!nota) throw new Error('Nomor pesanan wajib diisi.');

  var orders = readTable('pesanan');
  var order = null;
  for (var i = 0; i < orders.length; i++) {
    if (String(orders[i].nota_id) === nota) { order = orders[i]; break; }
  }
  if (!order) throw new Error('Pesanan tidak ditemukan.');

  var valid = STATUSES.concat(CANCEL_STATUSES);
  if (valid.indexOf(target) === -1) throw new Error('Status pesanan tidak valid.');
  if (target === order.status) return enrichOrder(order);
  if (!canTransition(order.status, target)) {
    throw new Error('Status tidak dapat diubah dari "' + order.status + '" ke "' + target + '".');
  }

  var timestamp = nowIso();
  var cancelled = isCancelStatus(target);
  var customers = readCustomers();
  var customer = null;
  for (var c = 0; c < customers.length; c++) {
    if (String(customers[c].id) === String(order.pelanggan_id)) { customer = customers[c]; break; }
  }

  if (cancelled) {
    restoreOrderStock(order, readProducts());
    restoreOrderVoucher(order);
    reversePoints(order, customer);
    order.status = target;
    order.updated_at = timestamp;
    updateById('pesanan', 'nota_id', nota, {
      status: target,
      updated_at: timestamp
    });
  } else {
    var targetIndex = STATUSES.indexOf(target);
    var patch = { status: target, updated_at: timestamp };
    STATUSES.slice(0, targetIndex + 1).forEach(function (s) {
      var field = STATUS_TIME_FIELD[s];
      if (!order[field]) patch[field] = timestamp;
    });
    updateById('pesanan', 'nota_id', nota, patch);
    order.status = target;
    order.updated_at = timestamp;
    STATUSES.slice(0, targetIndex + 1).forEach(function (s) {
      var field = STATUS_TIME_FIELD[s];
      if (!order[field]) order[field] = timestamp;
    });
    if (target === 'Tiba di Lokasi') awardPoints(order, customer, getSettings());
  }

  var transactions = readTable('transaksi');
  for (var t = 0; t < transactions.length; t++) {
    if (String(transactions[t].nota_id) === nota) {
      updateById('transaksi', 'id', transactions[t].id, {
        status: target,
        total_bayar: num(order.total_bayar)
      });
      break;
    }
  }

  bumpStockMeta(timestamp);
  rebuildTodayDaily(readProducts());
  invalidateStockCache();
  return enrichOrder(order);
}

function apiCancelOrder(body) {
  var payload = body || {};
  var result = apiUpdateOrderStatus({
    nota_id: payload.nota_id,
    status: 'Dibatalkan'
  });
  if (payload.alasan) {
    updateById('pesanan', 'nota_id', payload.nota_id, {
      alasan_batal: cleanText(payload.alasan, 300),
      updated_at: nowIso()
    });
    result.alasan_batal = cleanText(payload.alasan, 300);
  }
  return result;
}

function apiReturnOrder(body) {
  var payload = body || {};
  var result = apiUpdateOrderStatus({
    nota_id: payload.nota_id,
    status: 'Dikembalikan'
  });
  if (payload.alasan) {
    updateById('pesanan', 'nota_id', payload.nota_id, {
      alasan_batal: cleanText(payload.alasan, 300),
      updated_at: nowIso()
    });
    result.alasan_batal = cleanText(payload.alasan, 300);
  }
  return result;
}

/* ========================================================================== */
/*  API PEMILIK: DASHBOARD, KATALOG, STOK, PROMO, VOUCHER, PENGATURAN         */
/* ========================================================================== */

function adminDashboard(input) {
  var now = new Date();
  var todayKey = dateKey(now);
  var settings = input.settings;
  var orders = input.orders || [];
  var details = input.details || [];
  var live = orders.filter(function (o) { return !isCancelStatus(o.status); });

  var omsetHariIni = 0;
  var pesananHariIni = 0;
  var omset7 = 0;
  var totalOmset = 0;
  var piutang = 0;
  var keys7 = [];
  var i;
  for (i = 6; i >= 0; i--) keys7.push(dateKey(addDays(now, -i)));

  var dailyMap = {};
  for (i = 29; i >= 0; i--) {
    var dayKey = dateKey(addDays(now, -i));
    dailyMap[dayKey] = {
      tanggal: dayKey,
      label: shortLabel(dayKey),
      omset: 0,
      pesanan: 0
    };
  }

  live.forEach(function (o) {
    var key = dateKey(o.tanggal);
    var total = num(o.total_bayar);
    totalOmset += total;
    if (key === todayKey) {
      omsetHariIni += total;
      pesananHariIni += 1;
    }
    if (keys7.indexOf(key) !== -1) omset7 += total;
    if (dailyMap[key]) {
      dailyMap[key].omset += total;
      dailyMap[key].pesanan += 1;
    }
  });

  (input.bon || []).forEach(function (b) {
    if (String(b.status) !== 'lunas') piutang += num(b.sisa);
  });

  var catMap = {};
  (input.kategori || []).forEach(function (k) { catMap[String(k.id)] = k.nama_kategori; });
  var products = (input.produk || []).map(function (p) {
    return Object.assign({}, p, { kategori_nama: catMap[String(p.kategori_id)] || 'Lainnya' });
  });

  var orderMap = {};
  orders.forEach(function (o) { orderMap[String(o.nota_id)] = o; });
  var qtyByProduct = {};
  details.forEach(function (d) {
    var order = orderMap[String(d.nota_id)];
    if (!order || isCancelStatus(order.status)) return;
    if (dateKey(order.tanggal) !== todayKey) return;
    qtyByProduct[String(d.produk_id)] = num(qtyByProduct[String(d.produk_id)]) + num(d.jumlah);
  });

  var topSellers = products.map(function (p) {
    return Object.assign({}, p, {
      qty_hari_ini: num(qtyByProduct[String(p.id)]),
      omzet: num(p.penjualan) * num(p.harga)
    });
  }).sort(function (a, b) {
    if (b.qty_hari_ini !== a.qty_hari_ini) return b.qty_hari_ini - a.qty_hari_ini;
    return num(b.penjualan) - num(a.penjualan);
  }).slice(0, 5);

  var statusCounts = {};
  orders.forEach(function (o) {
    statusCounts[String(o.status)] = num(statusCounts[String(o.status)]) + 1;
  });

  var weekly = [];
  for (i = 5; i >= 0; i--) {
    var end = addDays(now, -i * 7);
    var start = addDays(end, -6);
    var startKey = dateKey(start);
    var endKey = dateKey(end);
    var totalWeek = 0;
    var countWeek = 0;
    live.forEach(function (o) {
      var key = dateKey(o.tanggal);
      if (key >= startKey && key <= endKey) {
        totalWeek += num(o.total_bayar);
        countWeek += 1;
      }
    });
    weekly.push({
      label: shortLabel(startKey) + '–' + shortLabel(endKey),
      omset: totalWeek,
      pesanan: countWeek
    });
  }

  var lowStock = products.filter(function (p) {
    return p.aktif !== false && num(p.stok) <= num(settings.low_stock);
  }).sort(function (a, b) { return num(a.stok) - num(b.stok); });

  var poinHariIni = (input.poin_log || []).filter(function (l) {
    return String(l.jenis) === 'masuk' && dateKey(l.tanggal) === todayKey;
  }).reduce(function (sum, l) { return sum + num(l.jumlah); }, 0);

  return {
    omset_hari_ini: omsetHariIni,
    pesanan_hari_ini: pesananHariIni,
    omset_7_hari: omset7,
    total_omset: totalOmset,
    total_pesanan: orders.length,
    pesanan_aktif: orders.filter(function (o) {
      return !isCancelStatus(o.status) && String(o.status) !== 'Tiba di Lokasi';
    }).length,
    perlu_diproses: orders.filter(function (o) {
      return String(o.status) === 'Diterima' || String(o.status) === 'Dikemas';
    }).length,
    stok_kritis: lowStock.length,
    stok_menipis: lowStock.filter(function (p) { return num(p.stok) > 0; }).length,
    stok_habis: products.filter(function (p) { return num(p.stok) <= 0; }).length,
    total_produk: products.length,
    total_pelanggan: (input.pelanggan || []).length,
    rata_rata_order: live.length ? totalOmset / live.length : 0,
    piutang: piutang,
    status_counts: statusCounts,
    daily: Object.keys(dailyMap).map(function (k) { return dailyMap[k]; }),
    weekly: weekly,
    top_sellers: topSellers,
    low_stock: lowStock.slice(0, 10),
    poin_hari_ini: poinHariIni
  };
}

function apiAdmin() {
  requireSetupQuiet();
  var cached = cacheGet(CACHE_KEYS.admin);
  if (cached) return cached;

  var ctx = buildOrderContext();
  var kategori = getKategori();
  var settings = getSettings();
  var ordersRaw = readTable('pesanan').slice().sort(function (a, b) {
    return dateMs(b.tanggal) - dateMs(a.tanggal);
  });
  var orders = ordersRaw.map(function (o) { return enrichOrder(o, ctx); });
  var products = attachKategori(ctx.products, kategori);
  var customers = ctx.customers;

  var promos = readPromos();
  var catalogList = readVoucherCatalog();
  var catalogMap = {};
  catalogList.forEach(function (v) { catalogMap[String(v.id)] = v; });

  var vouchers = readVoucherCustomers().map(function (v) {
    var cust = ctx.customerMap[String(v.pelanggan_id)] || {};
    var cat = catalogMap[String(v.katalog_id)] || {};
    return Object.assign({}, v, {
      nama_pelanggan: cust.nama_lengkap || 'Pelanggan',
      telepon: cust.telepon || '',
      nama: cat.nama || 'Voucher',
      nilai: num(cat.nilai)
    });
  }).sort(function (a, b) { return dateMs(b.tgl_tukar) - dateMs(a.tgl_tukar); });

  var poinLog = readPoinLog().sort(function (a, b) {
    return dateMs(b.tanggal) - dateMs(a.tanggal);
  });
  var stokLog = readStokLog().sort(function (a, b) {
    return dateMs(b.tanggal) - dateMs(a.tanggal);
  }).slice(0, CONFIG.MAX_LOG_ROWS);
  var transaksi = readTable('transaksi').sort(function (a, b) {
    return dateMs(b.tanggal) - dateMs(a.tanggal);
  }).slice(0, CONFIG.MAX_LOG_ROWS);

  var payload = {
    produk: products,
    kategori: kategori,
    pelanggan: customers.slice().sort(function (a, b) {
      return num(b.total_belanja) - num(a.total_belanja);
    }),
    pesanan: orders,
    stok_log: stokLog,
    transaksi: transaksi,
    promo: promos,
    zona_ongkir: readZones(),
    voucher_katalog: catalogList,
    voucher_pelanggan: vouchers,
    poin_log: poinLog.slice(0, 100),
    stok_harian: readTable('stok_harian'),
    pengaturan: settings,
    bon: readBon(),
    bon_bayar: readBonBayar(),
    stok_alert: readAlerts(),
    rutinitas: readRoutines(),
    kode_promo: readKodePromo(),
    backup_log: readTable('backup_log'),
    dashboard: adminDashboard({
      settings: settings,
      orders: orders,
      details: ctx.details,
      produk: products,
      kategori: kategori,
      pelanggan: customers,
      bon: readBon(),
      poin_log: poinLog
    }),
    meta: {
      mode: 'live',
      server_time: nowIso(),
      low_stock_threshold: settings.low_stock,
      versi_stok: num(getMeta('versi_stok', 1)),
      stok_diperbarui: getMeta('stok_diperbarui', nowIso()),
      backup_terakhir: getMeta('backup_terakhir', ''),
      toko_buka: settings.toko_buka
    }
  };

  cachePut(CACHE_KEYS.admin, payload, CONFIG.CACHE_ADMIN_SECONDS);
  return payload;
}

/* ========================================================================== */
/*  KATALOG PRODUK                                                           */
/* ========================================================================== */

function apiSaveProduct(body) {
  var input = (body && body.produk) || {};
  var nama = cleanText(input.nama_produk, 160);
  if (!nama) throw new Error('Nama produk wajib diisi.');

  var kategoriId = String(input.kategori_id || '').trim();
  if (!kategoriId) throw new Error('Kategori produk wajib dipilih.');
  var kategoriList = getKategori();
  var kategoriExists = kategoriList.some(function (k) { return String(k.id) === kategoriId; });
  if (!kategoriExists) throw new Error('Kategori produk tidak ditemukan.');

  var harga = num(input.harga);
  var hargaBeli = num(input.harga_beli);
  var hargaReseller = num(input.harga_reseller);
  var stokTarget = num(input.stok);
  if (!(harga > 0)) throw new Error('Harga jual harus lebih dari 0.');
  if (hargaBeli < 0 || stokTarget < 0) throw new Error('Harga beli dan stok tidak boleh negatif.');
  if (hargaBeli > harga) throw new Error('Harga beli tidak boleh melebihi harga jual.');
  if (hargaReseller < 0) throw new Error('Harga reseller tidak boleh negatif.');

  var timestamp = nowIso();
  var products = readProducts();
  var product = null;
  if (input.id) {
    for (var i = 0; i < products.length; i++) {
      if (String(products[i].id) === String(input.id)) { product = products[i]; break; }
    }
    if (!product) throw new Error('Produk tidak ditemukan.');
  }

  if (product) {
    product.nama_produk = nama;
    product.kategori_id = kategoriId;
    product.harga = Math.round(harga);
    product.harga_beli = Math.round(hargaBeli);
    product.harga_reseller = Math.round(hargaReseller);
    product.badge_status = cleanText(input.badge_status, 40);
    product.alias = cleanText(input.alias, 200);
    product.deskripsi = cleanText(input.deskripsi, 600);
    product.gambar = cleanUrl(input.gambar);
    product.satuan = cleanText(input.satuan, 40) || 'pcs';
    product.min_order = Math.max(1, Math.floor(num(input.min_order) || 1));
    product.aktif = input.aktif !== false;
    product.updated_at = timestamp;

    var diff = Math.abs(stokTarget - num(product.stok));
    if (diff > 0) {
      stockMove(
        product,
        stokTarget > num(product.stok) ? 'masuk' : 'keluar',
        diff,
        'Penyesuaian stok dari katalog',
        'KATALOG',
        timestamp
      );
    }
    persistProduct(product);
  } else {
    product = {
      id: nextId('P', 'produk', 'id', 3),
      nama_produk: nama,
      kategori_id: kategoriId,
      harga: Math.round(harga),
      harga_beli: Math.round(hargaBeli),
      harga_reseller: Math.round(hargaReseller),
      stok: 0,
      penjualan: 0,
      badge_status: cleanText(input.badge_status, 40),
      alias: cleanText(input.alias, 200),
      deskripsi: cleanText(input.deskripsi, 600),
      gambar: cleanUrl(input.gambar),
      satuan: cleanText(input.satuan, 40) || 'pcs',
      min_order: Math.max(1, Math.floor(num(input.min_order) || 1)),
      aktif: input.aktif !== false,
      created_at: timestamp,
      updated_at: timestamp
    };
    appendObject('produk', product);
    if (stokTarget > 0) {
      stockMove(product, 'masuk', stokTarget, 'Stok awal produk baru', product.id, timestamp);
      persistProduct(product);
    }
  }

  var version = bumpStockMeta(timestamp);
  rebuildTodayDaily(readProducts());
  invalidateStockCache();

  var result = findProduct(product.id) || product;
  result.versi_stok = version;
  return result;
}

function apiDeleteProduct(body) {
  var id = String((body && body.id) || '').trim();
  if (!id) throw new Error('Produk yang dihapus tidak diketahui.');
  var product = findProduct(id);
  if (!product) throw new Error('Produk tidak ditemukan.');

  var details = readTable('pesanan_detail');
  var used = details.some(function (d) { return String(d.produk_id) === id; });
  if (used) {
    /* Jangan hapus produk yang sudah pernah terjual agar riwayat pesanan utuh. */
    var patch = { aktif: false, updated_at: nowIso() };
    updateById('produk', 'id', id, patch);
    product.aktif = false;
    bumpStockMeta(patch.updated_at);
    invalidateCache();
    return { id: id, dinonaktifkan: true };
  }

  deleteById('produk', 'id', id);
  bumpStockMeta();
  rebuildTodayDaily(readProducts());
  invalidateStockCache();
  return { id: id, dinonaktifkan: false };
}

function apiStockMutation(body) {
  var input = body || {};
  var produkId = String(input.produk_id || '').trim();
  if (!produkId) throw new Error('Pilih produk yang stoknya ingin diubah.');
  var product = findProduct(produkId);
  if (!product) throw new Error('Produk tidak ditemukan.');

  var jenis = String(input.jenis).toLowerCase() === 'masuk' ? 'masuk' : 'keluar';
  var jumlah = parseInt(input.jumlah, 10) || 0;
  if (jumlah <= 0) throw new Error('Jumlah mutasi harus lebih dari 0.');
  if (jenis === 'keluar' && jumlah > num(product.stok)) {
    throw new Error('Stok tidak cukup. Stok saat ini ' + num(product.stok) + ' ' + (product.satuan || 'pcs') + '.');
  }

  var timestamp = nowIso();
  var log = stockMove(
    product,
    jenis,
    jumlah,
    cleanText(input.keterangan, 300) || (jenis === 'masuk' ? 'Barang masuk' : 'Barang keluar'),
    'MANUAL',
    timestamp
  );
  persistProduct(product);

  if (jenis === 'masuk' && num(product.stok) > 0) {
    readAlerts().forEach(function (a) {
      if (String(a.produk_id) === String(product.id) && String(a.status) === 'menunggu') {
        updateById('stok_alert', 'id', a.id, { status: 'tersedia', updated_at: timestamp });
      }
    });
  }

  bumpStockMeta(timestamp);
  rebuildTodayDaily(readProducts());
  invalidateStockCache();
  return { produk: product, log: log };
}

/* ========================================================================== */
/*  PROMO PRODUK                                                             */
/* ========================================================================== */

function apiSavePromo(body) {
  var input = body || {};
  var list = Array.isArray(input.promos) ? input.promos : [input];
  var products = readProducts();
  var saved = [];
  var timestamp = nowIso();

  list.forEach(function (item) {
    var produkId = String(item.produk_id || '');
    var exists = products.some(function (p) { return String(p.id) === produkId; });
    if (!exists) throw new Error('Pilih produk yang akan didiskon.');

    var tipe = String(item.tipe || 'persen').toLowerCase() === 'nominal' ? 'nominal' : 'persen';
    var nilai = num(item.nilai);
    if (!(nilai > 0)) throw new Error('Nilai diskon harus lebih dari 0.');
    if (tipe === 'persen' && nilai > 100) throw new Error('Diskon persen maksimal 100%.');
    if (item.mulai && item.selesai && dateMs(item.mulai) > dateMs(item.selesai)) {
      throw new Error('Tanggal mulai tidak boleh setelah tanggal selesai.');
    }

    var promo = null;
    if (item.id) {
      var existing = readPromos();
      for (var i = 0; i < existing.length; i++) {
        if (String(existing[i].id) === String(item.id)) { promo = existing[i]; break; }
      }
    }

    var patch = {
      produk_id: produkId,
      tipe: tipe,
      nilai: Math.round(nilai),
      mulai: String(item.mulai || ''),
      selesai: String(item.selesai || ''),
      aktif: item.aktif !== false,
      updated_at: timestamp
    };

    if (promo) {
      updateById('promo', 'id', promo.id, patch);
      saved.push(Object.assign({}, promo, patch));
    } else {
      promo = Object.assign({
        id: nextId('PR', 'promo', 'id', 2),
        created_at: timestamp
      }, patch);
      appendObject('promo', promo);
      saved.push(promo);
    }
  });

  invalidateCache();
  return { promo: saved };
}

function apiStopPromo(body) {
  var id = String((body && body.id) || '').trim();
  if (!id) throw new Error('Promo tidak ditemukan.');
  var promos = readPromos();
  var promo = null;
  for (var i = 0; i < promos.length; i++) {
    if (String(promos[i].id) === id) { promo = promos[i]; break; }
  }
  if (!promo) throw new Error('Promo tidak ditemukan.');

  var timestamp = nowIso();
  promo.aktif = false;
  promo.updated_at = timestamp;
  updateById('promo', 'id', id, { aktif: false, updated_at: timestamp });
  invalidateCache();
  return promo;
}

function apiDeletePromo(body) {
  var id = String((body && body.id) || '').trim();
  if (!id) throw new Error('Promo tidak ditemukan.');
  var exists = readPromos().some(function (p) { return String(p.id) === id; });
  if (!exists) throw new Error('Promo tidak ditemukan.');
  deleteById('promo', 'id', id);
  invalidateCache();
  return { id: id };
}

/* ========================================================================== */
/*  VOUCHER PELANGGAN                                                        */
/* ========================================================================== */

function apiSaveVoucherKatalog(body) {
  var input = body || {};
  var nama = cleanText(input.nama, 120);
  if (!nama) throw new Error('Nama voucher wajib diisi.');

  var poin = num(input.poin_dibutuhkan);
  var nilai = num(input.nilai);
  if (!(poin > 0)) throw new Error('Poin yang dibutuhkan harus lebih dari 0.');
  if (!(nilai > 0)) throw new Error('Nilai voucher harus lebih dari 0.');

  var tipe = String(input.tipe || 'nominal').toLowerCase() === 'persen' ? 'persen' : 'nominal';
  if (tipe === 'persen' && nilai > 100) throw new Error('Nilai persen maksimal 100%.');

  var timestamp = nowIso();
  var catalog = readVoucherCatalog();
  var voucher = null;
  if (input.id) {
    for (var i = 0; i < catalog.length; i++) {
      if (String(catalog[i].id) === String(input.id)) { voucher = catalog[i]; break; }
    }
    if (!voucher) throw new Error('Voucher tidak ditemukan.');
  }

  var patch = {
    nama: nama,
    poin_dibutuhkan: Math.round(poin),
    tipe: tipe,
    nilai: Math.round(nilai),
    min_belanja: Math.round(num(input.min_belanja)),
    masa_berlaku_hari: Math.round(num(input.masa_berlaku_hari) || 30),
    aktif: input.aktif !== false,
    updated_at: timestamp
  };

  if (voucher) {
    updateById('voucher_katalog', 'id', voucher.id, patch);
    invalidateCache();
    return Object.assign({}, voucher, patch);
  }

  voucher = Object.assign({
    id: nextId('V', 'voucher_katalog', 'id', 2),
    created_at: timestamp
  }, patch);
  appendObject('voucher_katalog', voucher);
  invalidateCache();
  return voucher;
}

/* ========================================================================== */
/*  PENGATURAN & ZONA ONGKIR                                                 */
/* ========================================================================== */

function apiSaveSettings(body) {
  var input = (body && body.settings) || {};
  var patch = {};

  Object.keys(SETTINGS_DEFAULTS).forEach(function (key) {
    var value = input[key];
    if (value === undefined || value === null || value === '') return;
    if (typeof SETTINGS_DEFAULTS[key] === 'number') {
      var parsed = num(value);
      if (parsed < 0) throw new Error('Nilai pengaturan ' + key + ' tidak boleh negatif.');
      patch[key] = parsed;
    } else {
      patch[key] = value;
    }
  });

  if (patch.toko_buka !== undefined) {
    patch.toko_buka = patch.toko_buka === true || patch.toko_buka === 'true' ||
      patch.toko_buka === 'TRUE' || patch.toko_buka === 1 || patch.toko_buka === '1';
  }
  if (patch.radius_gratis_km !== undefined && patch.radius_gratis_km <= 0) {
    throw new Error('Radius gratis ongkir harus lebih dari 0 km.');
  }
  if (patch.maks_jarak_antar_km !== undefined && patch.maks_jarak_antar_km <= 0) {
    throw new Error('Maksimal jarak antar harus lebih dari 0 km.');
  }
  if (patch.faktor_jalan !== undefined && patch.faktor_jalan < 1) {
    throw new Error('Faktor jalan minimal 1.');
  }
  if (patch.jam_buka !== undefined) patch.jam_buka = String(patch.jam_buka);
  if (patch.jam_tutup !== undefined) patch.jam_tutup = String(patch.jam_tutup);

  setSettingsPatch(patch);
  return getSettings();
}

function apiSaveZona(body) {
  var input = body || {};
  var list = Array.isArray(input.zona) ? input.zona : [input];
  var saved = [];
  var zones = readZones();

  list.forEach(function (item) {
    var kelurahan = cleanText(item.kelurahan, 80);
    if (!kelurahan) throw new Error('Nama kelurahan wajib diisi.');
    var jarak = num(item.jarak_km);
    var tarif = num(item.tarif);
    if (!(jarak > 0)) throw new Error('Jarak zona harus lebih dari 0 km.');
    if (tarif < 0) throw new Error('Tarif tidak boleh negatif.');

    var zone = null;
    if (item.id) {
      for (var i = 0; i < zones.length; i++) {
        if (String(zones[i].id) === String(item.id)) { zone = zones[i]; break; }
      }
    }

    var patch = {
      kelurahan: kelurahan,
      kecamatan: cleanText(item.kecamatan, 80),
      jarak_km: Math.round(jarak * 100) / 100,
      tarif: Math.round(tarif),
      aktif: item.aktif !== false
    };

    if (zone) {
      updateById('zona_ongkir', 'id', zone.id, patch);
      saved.push(Object.assign({}, zone, patch));
    } else {
      zone = Object.assign({ id: nextId('Z', 'zona_ongkir', 'id', 2) }, patch);
      appendObject('zona_ongkir', zone);
      saved.push(zone);
    }
  });

  invalidateCache();
  return { zona: saved };
}

function apiSaveKodePromo(body) {
  var item = body || {};
  var kode = String(item.kode || '').trim().toUpperCase();
  if (!kode) throw new Error('Kode promo wajib diisi.');
  if (!/^[A-Z0-9_-]{3,24}$/.test(kode)) {
    throw new Error('Kode promo hanya boleh huruf, angka, garis bawah, atau strip (3-24 karakter).');
  }

  var list = readKodePromo();
  var duplicate = list.some(function (k) {
    return String(k.kode) === kode && String(k.id) !== String(item.id || '');
  });
  if (duplicate) throw new Error('Kode promo sudah dipakai.');

  var nilai = num(item.nilai);
  if (!(nilai > 0)) throw new Error('Nilai kode promo harus lebih dari 0.');
  var tipe = String(item.tipe || 'persen').toLowerCase() === 'nominal' ? 'nominal' : 'persen';
  if (tipe === 'persen' && nilai > 100) throw new Error('Nilai persen maksimal 100%.');
  if (item.mulai && item.selesai && dateMs(item.mulai) > dateMs(item.selesai)) {
    throw new Error('Tanggal mulai tidak boleh setelah tanggal selesai.');
  }

  var timestamp = nowIso();
  var promo = null;
  if (item.id) {
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(item.id)) { promo = list[i]; break; }
    }
    if (!promo) throw new Error('Kode promo tidak ditemukan.');
  }

  var patch = {
    kode: kode,
    tipe: tipe,
    nilai: Math.round(nilai),
    min_belanja: Math.round(num(item.min_belanja)),
    mulai: String(item.mulai || ''),
    selesai: String(item.selesai || ''),
    kuota: Math.round(num(item.kuota)),
    aktif: item.aktif !== false,
    updated_at: timestamp
  };

  if (promo) {
    updateById('kode_promo', 'id', promo.id, patch);
    invalidateCache();
    return Object.assign({}, promo, patch);
  }

  promo = Object.assign({
    id: nextId('KP', 'kode_promo', 'id', 2),
    terpakai: 0,
    created_at: timestamp
  }, patch);
  appendObject('kode_promo', promo);
  invalidateCache();
  return promo;
}

function apiStopKodePromo(body) {
  var id = String((body && body.id) || '').trim();
  if (!id) throw new Error('Kode promo tidak ditemukan.');
  var list = readKodePromo();
  var promo = null;
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].id) === id) { promo = list[i]; break; }
  }
  if (!promo) throw new Error('Kode promo tidak ditemukan.');

  var timestamp = nowIso();
  promo.aktif = false;
  promo.updated_at = timestamp;
  updateById('kode_promo', 'id', id, { aktif: false, updated_at: timestamp });
  invalidateCache();
  return promo;
}

/* ========================================================================== */
/*  BON, PELANGGAN, DAN PENINGAT STOK                                        */
/* ========================================================================== */

function apiCreateBon(body) {
  var input = body || {};
  var customer = null;
  var customers = readCustomers();
  for (var i = 0; i < customers.length; i++) {
    if (String(customers[i].id) === String(input.pelanggan_id)) { customer = customers[i]; break; }
  }
  if (!customer) throw new Error('Pilih pelanggan untuk bon ini.');

  var total = num(input.total);
  if (!(total > 0)) throw new Error('Nilai bon harus lebih dari 0.');

  var timestamp = nowIso();
  var bon = {
    id: nextId('BON-', 'bon', 'id', 4),
    pelanggan_id: customer.id,
    nota_id: String(input.nota_id || ''),
    total: Math.round(total),
    sisa: Math.round(total),
    status: 'belum',
    jatuh_tempo: cleanText(input.jatuh_tempo, 40),
    keterangan: cleanText(input.keterangan || 'Bon belanja', 300),
    created_at: timestamp,
    updated_at: timestamp
  };
  appendObject('bon', bon);
  invalidateCache();
  return bon;
}

function apiPayBon(body) {
  var input = body || {};
  var bons = readBon();
  var bon = null;
  for (var i = 0; i < bons.length; i++) {
    if (String(bons[i].id) === String(input.bon_id)) { bon = bons[i]; break; }
  }
  if (!bon) throw new Error('Bon tidak ditemukan.');
  if (String(bon.status) === 'lunas') throw new Error('Bon ini sudah lunas.');

  var jumlah = num(input.jumlah);
  var sisa = num(bon.sisa);
  if (!(jumlah > 0)) throw new Error('Jumlah bayar harus lebih dari 0.');
  if (jumlah > sisa) throw new Error('Jumlah bayar melebihi sisa bon (' + formatRupiah(sisa) + ').');

  var timestamp = nowIso();
  var bayar = {
    id: nextId('BB-', 'bon_bayar', 'id', 4),
    bon_id: bon.id,
    jumlah: Math.round(jumlah),
    tanggal: String(input.tanggal || timestamp),
    keterangan: cleanText(input.keterangan, 300),
    created_at: timestamp
  };
  appendObject('bon_bayar', bayar);

  bon.sisa = Math.round((sisa - jumlah) * 100) / 100;
  bon.status = bon.sisa <= 0 ? 'lunas' : 'sebagian';
  bon.updated_at = timestamp;
  updateById('bon', 'id', bon.id, {
    sisa: bon.sisa,
    status: bon.status,
    updated_at: timestamp
  });
  invalidateCache();
  return { bon: bon, bayar: bayar };
}

function apiMarkCustomerType(body) {
  var input = body || {};
  var customers = readCustomers();
  var customer = null;
  for (var i = 0; i < customers.length; i++) {
    if (String(customers[i].id) === String(input.pelanggan_id)) { customer = customers[i]; break; }
  }
  if (!customer) throw new Error('Pelanggan tidak ditemukan.');

  var tipe = String(input.tipe || '').toLowerCase() === 'warung' ? 'warung' : 'umum';
  var timestamp = nowIso();
  customer.tipe = tipe;
  customer.updated_at = timestamp;
  updateById('pelanggan', 'id', customer.id, { tipe: tipe, updated_at: timestamp });
  invalidateCache();
  return customer;
}

function apiNotifyAlert(body) {
  var input = body || {};
  var alerts = readAlerts();
  var alert = null;
  for (var i = 0; i < alerts.length; i++) {
    if (String(alerts[i].id) === String(input.id)) { alert = alerts[i]; break; }
  }
  if (!alert) throw new Error('Daftar tunggu tidak ditemukan.');

  var produk = findProduct(alert.produk_id);
  if (!produk) throw new Error('Produk tidak ditemukan.');
  if (num(produk.stok) <= 0) throw new Error('Stok produk ini masih kosong.');

  var timestamp = nowIso();
  alert.status = 'diberitahu';
  alert.updated_at = timestamp;
  updateById('stok_alert', 'id', alert.id, { status: 'diberitahu', updated_at: timestamp });

  var text = 'Halo ' + alert.nama + ', kabar baik! ' + produk.nama_produk +
    ' sudah tersedia lagi di ' + CONFIG.STORE.nama + '. Sisa ' + num(produk.stok) + ' ' +
    (produk.satuan || 'pcs') + '. Harga ' + formatRupiah(produk.harga) +
    '. Pesan sekarang: ' + CONFIG.STORE.telepon;
  return {
    alert: alert,
    produk: produk,
    wa_link: whatsappLink(alert.telepon, text),
    pesan: text
  };
}

function apiDeleteAlert(body) {
  var id = String((body && body.id) || '').trim();
  if (!id) throw new Error('Daftar tunggu tidak ditemukan.');
  var exists = readAlerts().some(function (a) { return String(a.id) === id; });
  if (!exists) throw new Error('Daftar tunggu tidak ditemukan.');
  deleteById('stok_alert', 'id', id);
  invalidateCache();
  return { id: id };
}

/* ========================================================================== */
/*  CADANGAN SPREADSHEET (DRIVE makeCopy)                                     */
/* ========================================================================== */

function trimTable(name, keep, field) {
  var rows = readTable(name);
  if (rows.length <= keep) return;
  var sorted = rows.slice().sort(function (a, b) {
    return dateMs(b[field || 'waktu']) - dateMs(a[field || 'waktu']);
  });
  var keepIds = {};
  sorted.slice(0, keep).forEach(function (row) { keepIds[String(row.id)] = true; });
  rows.forEach(function (row) {
    if (!keepIds[String(row.id)]) deleteById(name, 'id', row.id);
  });
}

/**
 * Membuat salinan spreadsheet ke Google Drive memakai DriveApp.makeCopy,
 * lalu mencatat waktu dan jumlah baris pada sheet backup_log dan meta.
 */
function backupSpreadsheet() {
  var ss = getSpreadsheet();
  var now = new Date();
  var waktu = now.toISOString();
  var stamp = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd HH.mm');
  var nama = 'Cadangan ' + CONFIG.STORE.nama_singkat + ' ' + stamp;

  var source = DriveApp.getFileById(ss.getId());
  var parents = source.getParents();
  var file = parents.hasNext() ? source.makeCopy(nama, parents.next()) : source.makeCopy(nama);

  var jumlah = {};
  Object.keys(TABLES).forEach(function (name) {
    jumlah[name] = readTable(name).length;
  });

  appendObject('backup_log', {
    id: nextId('BK-', 'backup_log', 'id', 4),
    waktu: waktu,
    nama: nama,
    jumlah_json: JSON.stringify(jumlah)
  });
  trimTable('backup_log', 20, 'waktu');
  setMeta('backup_terakhir', waktu);
  invalidateCache();

  return {
    waktu: waktu,
    nama: nama,
    file_id: file.getId(),
    url: file.getUrl(),
    jumlah: jumlah
  };
}

/* ========================================================================== */
/*  RINGKASAN HARIAN (WHATSAPP / EMAIL)                                      */
/* ========================================================================== */

var DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
var MONTHS_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function todayLong(value) {
  var d = value ? new Date(value) : new Date();
  var isoDow = parseInt(Utilities.formatDate(d, CONFIG.TIMEZONE, 'u'), 10) || 1;
  var day = parseInt(Utilities.formatDate(d, CONFIG.TIMEZONE, 'd'), 10);
  var month = parseInt(Utilities.formatDate(d, CONFIG.TIMEZONE, 'M'), 10) - 1;
  var year = Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy');
  return DAYS_ID[isoDow % 7] + ', ' + day + ' ' + (MONTHS_FULL_ID[month] || '') + ' ' + year;
}

/**
 * Ringkasan penjualan hari ini. Angka diambil dari pesanan yang tidak
 * dibatalkan/dikembalikan, sama seperti dashboard pemilik.
 */
function buildDailySummary() {
  var today = dateKey(new Date());
  var settings = getSettings();
  var orders = readTable('pesanan').filter(function (o) {
    return dateKey(o.tanggal) === today && !isCancelStatus(o.status);
  });

  var omset = orders.reduce(function (sum, o) { return sum + num(o.total_bayar); }, 0);

  var notaMap = {};
  orders.forEach(function (o) { notaMap[String(o.nota_id)] = true; });

  var qtyMap = {};
  readTable('pesanan_detail').forEach(function (d) {
    if (!notaMap[String(d.nota_id)]) return;
    var id = String(d.produk_id);
    qtyMap[id] = num(qtyMap[id]) + num(d.jumlah);
  });

  var products = readProducts();
  var productMap = {};
  products.forEach(function (p) { productMap[String(p.id)] = p; });

  var top = Object.keys(qtyMap).map(function (id) {
    var p = productMap[id] || {};
    return {
      nama: p.nama_produk || id,
      jumlah: num(qtyMap[id])
    };
  }).sort(function (a, b) { return b.jumlah - a.jumlah; }).slice(0, 5);

  var restock = products.filter(function (p) {
    return p.aktif !== false && num(p.stok) <= num(settings.low_stock);
  }).sort(function (a, b) { return num(a.stok) - num(b.stok); })
    .map(function (p) { return p.nama_produk + ' (sisa ' + num(p.stok) + ')'; });

  var lines = [
    '*Ringkasan ' + CONFIG.STORE.nama + '*',
    todayLong(),
    'Omset: ' + formatRupiah(omset),
    'Jumlah pesanan: ' + orders.length,
    '',
    'Terlaris hari ini:'
  ];
  if (top.length) {
    top.forEach(function (t, i) {
      lines.push((i + 1) + '. ' + t.nama + ' — ' + t.jumlah + ' pcs');
    });
  } else {
    lines.push('- Belum ada penjualan.');
  }
  lines.push('');
  lines.push('Perlu restock:');
  if (restock.length) {
    restock.slice(0, 8).forEach(function (r) { lines.push('- ' + r); });
  } else {
    lines.push('- Semua stok aman.');
  }

  var text = lines.join('\n');
  return {
    tanggal: today,
    omset: omset,
    jumlah_pesanan: orders.length,
    top: top,
    restock: restock,
    pesan: text,
    wa_link: whatsappLink(CONFIG.STORE.whatsapp, text),
    email_opsional: true
  };
}

function ownerEmail() {
  var fromProps = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
  return String(fromProps || CONFIG.OWNER_EMAIL || '').trim();
}

/**
 * Mengirim ringkasan harian ke OWNER_EMAIL bila diisi. Bila belum, ringkasan
 * tetap dibuat dan dikembalikan agar bisa disalin ke WhatsApp.
 */
function sendDailySummaryEmail() {
  var summary = buildDailySummary();
  var email = ownerEmail();
  if (!email) {
    return { sent: false, email: '', summary: summary };
  }
  MailApp.sendEmail({
    to: email,
    subject: 'Ringkasan ' + CONFIG.STORE.nama_singkat + ' ' + summary.tanggal,
    body: summary.pesan.replace(/\*/g, '')
  });
  return { sent: true, email: email, summary: summary };
}

/* ========================================================================== */
/*  TRIGGER HARIAN                                                           */
/* ========================================================================== */

function dailySummaryTrigger() {
  try {
    sendDailySummaryEmail();
  } catch (err) {
    console.error('Ringkasan harian gagal: ' + errorMessage(err));
  }
}

/**
 * Memasang satu trigger harian sekitar pukul 21.00. Trigger lama dengan nama
 * fungsi yang sama dihapus lebih dulu agar tidak dobel saat fungsi dijalankan
 * berulang.
 */
function installTriggers() {
  var existing = ScriptApp.getProjectTriggers();
  existing.forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'dailySummaryTrigger') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('dailySummaryTrigger')
    .timeBased()
    .atHour(21)
    .everyDays(1)
    .create();
  return { installed: true, hour: 21, handler: 'dailySummaryTrigger' };
}
