/* ==========================================================================
   Data contoh Mode Demo (dipisah agar mudah dibaca)
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const R = W.Rules;
  const U = W.U;
  const clone = function (obj) { return JSON.parse(JSON.stringify(obj)); };
  const nowIso = function () { return new Date().toISOString(); };
  const BACKUP_KEY = 'wgk_demo_backup_latest_v1';

  const KATEGORI = [
    { id: 'K01', nama_kategori: 'Sembako', ikon: '🌾' },
    { id: 'K02', nama_kategori: 'Minuman', ikon: '🥤' },
    { id: 'K03', nama_kategori: 'Snack', ikon: '🍪' },
    { id: 'K04', nama_kategori: 'Tisu & Kebersihan', ikon: '🧻' },
    { id: 'K05', nama_kategori: 'Bumbu Dapur', ikon: '🧂' },
    { id: 'K06', nama_kategori: 'Perawatan', ikon: '🧼' }
  ];

  const PHOTOS = {
    beras: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=700&q=80',
    minyak: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=700&q=80',
    gula: 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?auto=format&fit=crop&w=700&q=80',
    telur: 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=700&q=80',
    mie: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=700&q=80',
    kopi: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=700&q=80',
    teh: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=700&q=80',
    air: 'https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=700&q=80',
    susu: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=700&q=80',
    keripik: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=700&q=80',
    biskuit: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=700&q=80',
    kacang: 'https://images.unsplash.com/photo-1599599810694-b5b37304c041?auto=format&fit=crop&w=700&q=80',
    tisu: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?auto=format&fit=crop&w=700&q=80',
    tisuGulung: 'https://images.unsplash.com/photo-1585832770485-e61310b24b32?auto=format&fit=crop&w=700&q=80',
    sabun: 'https://images.unsplash.com/photo-1584305574647-0cc949a2bb9f?auto=format&fit=crop&w=700&q=80',
    deterjen: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?auto=format&fit=crop&w=700&q=80',
    kecap: 'https://images.unsplash.com/photo-1588449118542-4f8a1a8b0b8f?auto=format&fit=crop&w=700&q=80',
    saus: 'https://images.unsplash.com/photo-1472476443507-c7a5948772fc?auto=format&fit=crop&w=700&q=80'
  };

  const PRODUK = [
    { id: 'P001', nama_produk: 'Beras Premium Pandan Wangi 5 kg', kategori_id: 'K01', harga: 68500, harga_beli: 61000, harga_reseller: 65000, stok: 24, penjualan: 182, badge_status: 'Terlaris', alias: 'beras pandan wangi 5kg karung', deskripsi: 'Beras pulen premium kemasan karung 5 kg. Cocok untuk kebutuhan harian keluarga maupun warung makan.', gambar: PHOTOS.beras, satuan: 'karung 5 kg', min_order: 1, aktif: true },
    { id: 'P002', nama_produk: 'Minyak Goreng Sawit 2 L', kategori_id: 'K01', harga: 36500, harga_beli: 33500, harga_reseller: 35000, stok: 18, penjualan: 145, badge_status: 'Stok Bulanan', alias: 'minyak goreng 2 liter pouch', deskripsi: 'Minyak goreng jernih kemasan pouch 2 liter. Hemat untuk stok dapur sebulan.', gambar: PHOTOS.minyak, satuan: 'pouch 2 L', min_order: 1, aktif: true },
    { id: 'P003', nama_produk: 'Gula Pasir Kristal 1 kg', kategori_id: 'K01', harga: 17500, harga_beli: 15800, harga_reseller: 16800, stok: 42, penjualan: 201, badge_status: 'Terlaris', alias: 'gula pasir 1kg', deskripsi: 'Gula pasir putih kristal kemasan 1 kg. Bersih, mudah larut, dan cocok untuk semua masakan.', gambar: PHOTOS.gula, satuan: 'pack 1 kg', min_order: 1, aktif: true },
    { id: 'P004', nama_produk: 'Telur Ayam Negeri 1 kg', kategori_id: 'K01', harga: 29500, harga_beli: 27000, harga_reseller: 28200, stok: 30, penjualan: 168, badge_status: '', alias: 'telur ayam negeri kilo', deskripsi: 'Telur ayam negeri segar grade A. Harga grosir lebih hemat untuk kebutuhan warung dan rumah tangga.', gambar: PHOTOS.telur, satuan: 'kg', min_order: 1, aktif: true },
    { id: 'P005', nama_produk: 'Mi Instan Goreng Combo 1 Dus (40 pcs)', kategori_id: 'K01', harga: 128000, harga_beli: 113000, harga_reseller: 121000, stok: 12, penjualan: 74, badge_status: 'Combo Serbu', alias: 'mi instan dus 40 bungkus', deskripsi: 'Satu dus isi 40 bungkus mi instan goreng rasa favorit. Paling pas untuk stok warung.', gambar: PHOTOS.mie, satuan: 'dus 40 pcs', min_order: 1, aktif: true },
    { id: 'P006', nama_produk: 'Kopi Bubuk Robusta 250 g', kategori_id: 'K02', harga: 21000, harga_beli: 17500, harga_reseller: 19900, stok: 35, penjualan: 92, badge_status: 'Stok Bulanan', alias: 'kopi robusta bubuk 250 gram', deskripsi: 'Kopi robusta giling halus dengan aroma kuat. Kemasan 250 gram, cocok untuk seduhan harian.', gambar: PHOTOS.kopi, satuan: 'pack 250 g', min_order: 1, aktif: true },
    { id: 'P007', nama_produk: 'Teh Celup Melati 50 Kantung', kategori_id: 'K02', harga: 14500, harga_beli: 12000, harga_reseller: 13600, stok: 50, penjualan: 110, badge_status: '', alias: 'teh celup melati 50 kantung', deskripsi: 'Teh celup wangi melati isi 50 kantung. Praktis disajikan dingin maupun hangat.', gambar: PHOTOS.teh, satuan: 'box 50 kantong', min_order: 1, aktif: true },
    { id: 'P008', nama_produk: 'Air Mineral 600 ml 1 Dus (24 btl)', kategori_id: 'K02', harga: 42000, harga_beli: 37000, harga_reseller: 39800, stok: 20, penjualan: 88, badge_status: 'Combo Serbu', alias: 'air mineral 600ml dus 24 botol', deskripsi: 'Air mineral kemasan 600 ml dalam satu dus isi 24 botol. Cocok untuk acara dan stok warung.', gambar: PHOTOS.air, satuan: 'dus 24 botol', min_order: 1, aktif: true },
    { id: 'P009', nama_produk: 'Susu UHT Cokelat 1 L', kategori_id: 'K02', harga: 18500, harga_beli: 16200, harga_reseller: 17600, stok: 16, penjualan: 67, badge_status: '', alias: 'susu uht coklat 1 liter', deskripsi: 'Susu UHT rasa cokelat kemasan 1 liter. Simpan di suhu ruang sebelum dibuka.', gambar: PHOTOS.susu, satuan: 'kotak 1 L', min_order: 1, aktif: true },
    { id: 'P010', nama_produk: 'Keripik Singkong Pedas 200 g', kategori_id: 'K03', harga: 12000, harga_beli: 9500, harga_reseller: 11200, stok: 40, penjualan: 143, badge_status: 'Combo Serbu', alias: 'keripik singkong pedas 200 gram', deskripsi: 'Keripik singkong renyah dengan bumbu pedas manis. Kemasan 200 gram, resealable.', gambar: PHOTOS.keripik, satuan: 'pack 200 g', min_order: 1, aktif: true },
    { id: 'P011', nama_produk: 'Biskuit Kelapa 300 g', kategori_id: 'K03', harga: 16500, harga_beli: 13700, harga_reseller: 15600, stok: 28, penjualan: 58, badge_status: '', alias: 'biskuit kelapa 300 gram', deskripsi: 'Biskuit renyah dengan taburan kelapa. Cocok untuk camilan keluarga dan sajian tamu.', gambar: PHOTOS.biskuit, satuan: 'kaleng 300 g', min_order: 1, aktif: true },
    { id: 'P012', nama_produk: 'Kacang Atom 150 g', kategori_id: 'K03', harga: 9500, harga_beli: 7500, harga_reseller: 8900, stok: 33, penjualan: 76, badge_status: '', alias: 'kacang atom 150 gram', deskripsi: 'Kacang atom gurih dan renyah kemasan 150 gram. Camilan praktis untuk segala suasana.', gambar: PHOTOS.kacang, satuan: 'pack 150 g', min_order: 1, aktif: true },
    { id: 'P013', nama_produk: 'Tisu Wajah 250 Lembar', kategori_id: 'K04', harga: 15500, harga_beli: 12800, harga_reseller: 14500, stok: 26, penjualan: 121, badge_status: 'Terlaris', alias: 'tisu wajah 250 lembar', deskripsi: 'Tisu wajah lembut isi 250 lembar. Kuat menyerap dan aman untuk kulit.', gambar: PHOTOS.tisu, satuan: 'box 250 lembar', min_order: 1, aktif: true },
    { id: 'P014', nama_produk: 'Tisu Gulung 10 Roll', kategori_id: 'K04', harga: 38000, harga_beli: 33000, harga_reseller: 36400, stok: 14, penjualan: 64, badge_status: 'Stok Bulanan', alias: 'tisu gulung 10 roll', deskripsi: 'Tisu gulung 2 ply isi 10 roll. Hemat untuk kebutuhan toilet dan dapur.', gambar: PHOTOS.tisuGulung, satuan: 'pack 10 roll', min_order: 1, aktif: true },
    { id: 'P015', nama_produk: 'Sabun Mandi Cair Refill 1 L', kategori_id: 'K06', harga: 27500, harga_beli: 23500, harga_reseller: 26200, stok: 22, penjualan: 71, badge_status: '', alias: 'sabun mandi cair refill 1 liter', deskripsi: 'Sabun mandi cair refill 1 liter dengan aroma segar. Praktis untuk isi ulang pump bottle.', gambar: PHOTOS.sabun, satuan: 'pouch 1 L', min_order: 1, aktif: true },
    { id: 'P016', nama_produk: 'Deterjen Bubuk 1,8 kg', kategori_id: 'K04', harga: 41000, harga_beli: 36500, harga_reseller: 39500, stok: 17, penjualan: 89, badge_status: '', alias: 'deterjen bubuk 1,8kg', deskripsi: 'Deterjen bubuk konsentrat kemasan 1,8 kg. Efektif mengangkat noda dan wangi tahan lama.', gambar: PHOTOS.deterjen, satuan: 'pack 1,8 kg', min_order: 1, aktif: true },
    { id: 'P017', nama_produk: 'Kecap Manis 1 L', kategori_id: 'K05', harga: 18500, harga_beli: 15800, harga_reseller: 17600, stok: 30, penjualan: 95, badge_status: '', alias: 'kecap manis 1 liter', deskripsi: 'Kecap manis kental dari kedelai pilihan. Kemasan 1 liter untuk kebutuhan dapur.', gambar: PHOTOS.kecap, satuan: 'botol 1 L', min_order: 1, aktif: true },
    { id: 'P018', nama_produk: 'Saus Sambal 1 L', kategori_id: 'K05', harga: 16500, harga_beli: 13900, harga_reseller: 15800, stok: 8, penjualan: 83, badge_status: '', alias: 'saus sambal 1 liter', deskripsi: 'Saus sambal pedas kemasan 1 liter. Cocok untuk warung makan dan stok rumah.', gambar: PHOTOS.saus, satuan: 'botol 1 L', min_order: 1, aktif: true },
    { id: 'P019', nama_produk: 'Minyak Goreng Premium 1 L', kategori_id: 'K01', harga: 19500, harga_beli: 17000, harga_reseller: 18500, stok: 3, penjualan: 39, badge_status: 'Hampir Habis', alias: 'minyak premium 1 liter', deskripsi: 'Minyak goreng kemasan 1 liter, jernih dan tidak mudah tengik.', gambar: PHOTOS.minyak, satuan: 'pouch 1 L', min_order: 1, aktif: true },
    { id: 'P020', nama_produk: 'Susu Kental Manis 545 g', kategori_id: 'K02', harga: 12500, harga_beli: 10400, harga_reseller: 11800, stok: 0, penjualan: 52, badge_status: '', alias: 'susu kental manis kaleng', deskripsi: 'Susu kental manis kaleng 545 gram untuk minuman dan topping.', gambar: PHOTOS.susu, satuan: 'kaleng 545 g', min_order: 1, aktif: true },
    { id: 'P021', nama_produk: 'Kopi Susu Sachet 10 pcs', kategori_id: 'K02', harga: 23000, harga_beli: 19000, harga_reseller: 21800, stok: 6, penjualan: 41, badge_status: 'Baru', alias: 'kopi susu sachet 10', deskripsi: 'Kopi susu instan isi 10 sachet, praktis diseduh dingin maupun panas.', gambar: PHOTOS.kopi, satuan: 'pack 10 sachet', min_order: 1, aktif: true }
  ];

  const PELANGGAN = [
    { id: 'C001', nama_lengkap: 'Siti Rahmawati', telepon: '081234567801', alamat: 'Jl. Raya Cilangkap No. 17, RT 03/RW 04', kecamatan: 'Tapos', kelurahan: 'Cilangkap', tipe: 'umum' },
    { id: 'C002', nama_lengkap: 'Budi Santoso', telepon: '081234567802', alamat: 'Perumahan Tapos Indah Blok B2 No. 8', kecamatan: 'Tapos', kelurahan: 'Tapos', tipe: 'umum' },
    { id: 'C003', nama_lengkap: 'Dewi Lestari', telepon: '081234567803', alamat: 'Jl. H. Mawi No. 45, RT 02/RW 06', kecamatan: 'Tapos', kelurahan: 'Sukamaju Baru', tipe: 'umum' },
    { id: 'C004', nama_lengkap: 'Warung Bu Tini', telepon: '081234567804', alamat: 'Kios Pasar Cilangkap Blok A-12', kecamatan: 'Tapos', kelurahan: 'Cilangkap', tipe: 'warung' },
    { id: 'C005', nama_lengkap: 'Ahmad Fauzi', telepon: '081234567805', alamat: 'Jl. Jatijajar Raya No. 21', kecamatan: 'Tapos', kelurahan: 'Jatijajar', tipe: 'umum' },
    { id: 'C006', nama_lengkap: 'Rina Marlina', telepon: '081234567806', alamat: 'Cluster Depok Asri Blok C4 No. 5', kecamatan: 'Tapos', kelurahan: 'Cilangkap', tipe: 'umum' },
    { id: 'C007', nama_lengkap: 'Andi Pratama', telepon: '081234567807', alamat: 'Kp. Cilangkap RT 05/RW 02 No. 31', kecamatan: 'Tapos', kelurahan: 'Cilangkap', tipe: 'umum' },
    { id: 'C008', nama_lengkap: 'Maya Puspita', telepon: '081234567808', alamat: 'Jl. Radar Auri No. 9, Gg. Melati', kecamatan: 'Tapos', kelurahan: 'Cilangkap', tipe: 'umum' }
  ];

  function dateMinus(days, hours, minutes) {
    const d = new Date();
    d.setDate(d.getDate() - (days || 0));
    d.setHours(d.getHours() - (hours || 0));
    d.setMinutes(d.getMinutes() - (minutes || 0));
    return d;
  }

  function isoDayOffset(days, hour, minute) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour === undefined ? 9 : hour, minute === undefined ? 0 : minute, 0, 0);
    return d.toISOString();
  }

  function buildSeed() {
    const settings = R.mergeSettings(CFG.SETTINGS);
    const promo = [
      { id: 'PR01', produk_id: 'P003', tipe: 'persen', nilai: 10, mulai: isoDayOffset(-3, 0, 0), selesai: isoDayOffset(4, 23, 59), aktif: true, created_at: nowIso() },
      { id: 'PR02', produk_id: 'P007', tipe: 'nominal', nilai: 2000, mulai: isoDayOffset(-2, 0, 0), selesai: isoDayOffset(6, 23, 59), aktif: true, created_at: nowIso() },
      { id: 'PR03', produk_id: 'P010', tipe: 'persen', nilai: 15, mulai: isoDayOffset(-1, 0, 0), selesai: isoDayOffset(3, 23, 59), aktif: true, created_at: nowIso() },
      { id: 'PR04', produk_id: 'P013', tipe: 'persen', nilai: 10, mulai: isoDayOffset(-4, 0, 0), selesai: isoDayOffset(5, 23, 59), aktif: true, created_at: nowIso() },
      { id: 'PR05', produk_id: 'P018', tipe: 'nominal', nilai: 3000, mulai: isoDayOffset(-1, 0, 0), selesai: isoDayOffset(2, 23, 59), aktif: true, created_at: nowIso() },
      { id: 'PR06', produk_id: 'P011', tipe: 'persen', nilai: 20, mulai: isoDayOffset(-10, 0, 0), selesai: isoDayOffset(-2, 23, 59), aktif: true, created_at: nowIso() },
      { id: 'PR07', produk_id: 'P016', tipe: 'persen', nilai: 12, mulai: isoDayOffset(2, 0, 0), selesai: isoDayOffset(9, 23, 59), aktif: true, created_at: nowIso() }
    ];

    const products = clone(PRODUK).map(function (p) {
      p.created_at = dateMinus(30, 0, 0).toISOString();
      p.updated_at = nowIso();
      return p;
    });
    const targetStock = {};
    products.forEach(function (p) { targetStock[p.id] = Number(p.stok || 0); });

    const customers = clone(PELANGGAN).map(function (c) {
      c.poin = 0;
      c.total_belanja = 0;
      c.created_at = dateMinus(45, 0, 0).toISOString();
      c.updated_at = nowIso();
      return c;
    });

    const patterns = [
      { days: 0, status: 'Diterima', pay: 'qris', kirim: 'antar', cust: 0, qty: [2, 1] },
      { days: 0, status: 'Dikemas', pay: 'cod', kirim: 'antar', cust: 3, qty: [3, 2, 1] },
      { days: 0, status: 'Dikemas', pay: 'qris', kirim: 'ambil', cust: 5, qty: [1, 1] },
      { days: 0, status: 'Diterima', pay: 'qris', kirim: 'antar', cust: 4, qty: [6, 2] },
      { days: 1, status: 'Dalam Kurir', pay: 'qris', kirim: 'antar', cust: 1, qty: [2, 2, 1] },
      { days: 1, status: 'Tiba di Lokasi', pay: 'cod', kirim: 'antar', cust: 4, qty: [8, 4] },
      { days: 2, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'antar', cust: 2, qty: [2, 1, 2] },
      { days: 2, status: 'Tiba di Lokasi', pay: 'cod', kirim: 'ambil', cust: 6, qty: [3, 1] },
      { days: 3, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'antar', cust: 7, qty: [2, 3] },
      { days: 3, status: 'Tiba di Lokasi', pay: 'cod', kirim: 'antar', cust: 0, qty: [1, 1, 2] },
      { days: 4, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'ambil', cust: 3, qty: [4, 2] },
      { days: 5, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'antar', cust: 1, qty: [2, 2] },
      { days: 5, status: 'Tiba di Lokasi', pay: 'cod', kirim: 'antar', cust: 5, qty: [1, 3, 1] },
      { days: 6, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'antar', cust: 2, qty: [2, 1] },
      { days: 7, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'ambil', cust: 4, qty: [10, 6, 3] },
      { days: 8, status: 'Tiba di Lokasi', pay: 'cod', kirim: 'antar', cust: 6, qty: [1, 2] },
      { days: 9, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'antar', cust: 7, qty: [2, 2, 1] },
      { days: 10, status: 'Tiba di Lokasi', pay: 'qris', kirim: 'ambil', cust: 3, qty: [5, 2] }
    ];

    const orders = [];
    const details = [];
    const transactions = [];
    const productIndex = [0, 2, 1, 4, 3, 6, 5, 8, 7, 9, 12, 10, 11, 13, 15, 14, 16, 17, 18, 20];
    const loggedIn = {};
    const activePromos = promo.filter(function (x) {
      return R.isActiveWindow(x.mulai, x.selesai, new Date());
    });

    patterns.forEach(function (pat, i) {
      const customer = customers[pat.cust];
      const created = dateMinus(pat.days, (i * 2) % 9, (i * 7) % 50);
      const items = [];
      for (let j = 0; j < pat.qty.length; j++) {
        const p = products[productIndex[(i * 3 + j * 4) % productIndex.length]];
        if (!items.find(function (x) { return x.produk_id === p.id; })) {
          items.push({
            produk_id: p.id,
            nama_produk: p.nama_produk,
            gambar: p.gambar,
            jumlah: pat.qty[j],
            harga_satuan: p.harga
          });
        }
      }
      const subtotal = items.reduce(function (s, it) { return s + it.harga_satuan * it.jumlah; }, 0);
      const zona = R.ZONA_SEED.find(function (z) { return z.kelurahan === customer.kelurahan; }) || R.ZONA_SEED[0];
      let ongkir = 0;
      if (pat.kirim === 'antar') {
        const q = R.quoteForDistance(zona.jarak_km, subtotal, settings, zona);
        ongkir = q.ongkir;
      }
      const total = subtotal + ongkir;
      const iso = created.toISOString();
      const statusMap = {
        'Diterima': { diterima_at: iso, dikemas_at: '', dikirim_at: '', tiba_at: '' },
        'Dikemas': { diterima_at: iso, dikemas_at: new Date(created.getTime() + 35 * 60000).toISOString(), dikirim_at: '', tiba_at: '' },
        'Dalam Kurir': { diterima_at: iso, dikemas_at: new Date(created.getTime() + 30 * 60000).toISOString(), dikirim_at: new Date(created.getTime() + 95 * 60000).toISOString(), tiba_at: '' },
        'Tiba di Lokasi': { diterima_at: iso, dikemas_at: new Date(created.getTime() + 30 * 60000).toISOString(), dikirim_at: new Date(created.getTime() + 95 * 60000).toISOString(), tiba_at: new Date(created.getTime() + 180 * 60000).toISOString() }
      };
      const order = {
        nota_id: 'WGK-' + iso.slice(2, 10).replace(/-/g, '') + '-' + String(1001 + i),
        request_id: 'SEED-' + String(1001 + i),
        pelanggan_id: customer.id,
        tanggal: iso,
        status: pat.status,
        metode_kirim: pat.kirim,
        metode_bayar: pat.pay,
        sumber: 'online',
        ongkir: ongkir,
        ongkir_gratis: ongkir === 0,
        jarak_km: pat.kirim === 'antar' ? zona.jarak_km : null,
        zona_id: pat.kirim === 'antar' ? zona.id : '',
        subtotal: subtotal,
        diskon_promo: 0,
        subtotal_setelah_promo: subtotal,
        voucher_kode: '',
        voucher_diskon: 0,
        kode_promo: '',
        diskon_kode: 0,
        total_bayar: total,
        poin_didapat: 0,
        poin_diberikan: false,
        stock_restored: false,
        toko_tutup: false,
        catatan: i % 4 === 0 ? 'Tolong dibungkus rapi, ya.' : '',
        items: items,
        pembayaran_status: pat.pay === 'cod' ? 'Belum Dibayar (COD)' : 'Dibayar',
        qr_payload: pat.pay === 'qris' ? 'QRIS.SIMULASI|' + customer.telepon + '|' + total : '',
        created_at: iso,
        updated_at: iso,
        ...statusMap[pat.status]
      };
      orders.push(order);
      transactions.push({
        id: 'TRX-' + String(1001 + i),
        nota_id: order.nota_id,
        tanggal: iso,
        total_bayar: total,
        status: pat.status,
        metode_bayar: pat.pay,
        metode_kirim: pat.kirim,
        ongkir: ongkir
      });
    });

    // Hitung kebutuhan stok awal agar stok akhir = target katalog.
    const soldMap = {};
    orders.forEach(function (o) {
      o.items.forEach(function (it) {
        soldMap[it.produk_id] = (soldMap[it.produk_id] || 0) + it.jumlah;
      });
    });
    const restockPlan = {
      P001: [{ days: -6, qty: 12 }],
      P002: [{ days: -5, qty: 8 }],
      P003: [{ days: -6, qty: 20 }, { days: -2, qty: 10 }],
      P004: [{ days: -4, qty: 12 }],
      P005: [{ days: -5, qty: 6 }],
      P007: [{ days: -3, qty: 20 }],
      P010: [{ days: -2, qty: 15 }],
      P013: [{ days: -4, qty: 10 }]
    };
    const restockTotal = {};
    Object.keys(restockPlan).forEach(function (pid) {
      restockTotal[pid] = restockPlan[pid].reduce(function (s, x) { return s + x.qty; }, 0);
    });
    const stokAwal = {};
    products.forEach(function (p) {
      stokAwal[p.id] = Math.max(0, targetStock[p.id] + (soldMap[p.id] || 0) - (restockTotal[p.id] || 0));
    });

    const events = [];
    products.forEach(function (p) {
      if (stokAwal[p.id] > 0) {
        events.push({ at: dateMinus(12, 0, 0), p: p.id, jenis: 'masuk', qty: stokAwal[p.id], ket: 'Stok awal katalog', ref: 'SETUP' });
      }
    });
    Object.keys(restockPlan).forEach(function (pid) {
      restockPlan[pid].forEach(function (r) {
        events.push({ at: dateMinus(Math.abs(r.days), 1, 0), p: pid, jenis: 'masuk', qty: r.qty, ket: 'Barang masuk dari supplier', ref: 'SUPPLIER' });
      });
    });
    orders.forEach(function (o) {
      o.items.forEach(function (it) {
        events.push({ at: new Date(new Date(o.tanggal).getTime() + 2 * 60000), p: it.produk_id, jenis: 'keluar', qty: it.jumlah, ket: 'Penjualan online ' + o.nota_id, ref: o.nota_id });
      });
    });
    events.sort(function (a, b) { return a.at - b.at; });

    const logs = [];
    const stockNow = {};
    products.forEach(function (p) { stockNow[p.id] = 0; });
    const endOfDay = {};
    events.forEach(function (ev, idx) {
      const p = products.find(function (x) { return x.id === ev.p; });
      if (!p) return;
      const before = stockNow[p.id] || 0;
      const after = ev.jenis === 'masuk' ? before + ev.qty : Math.max(0, before - ev.qty);
      stockNow[p.id] = after;
      const at = ev.at instanceof Date ? ev.at : new Date(ev.at);
      const log = {
        id: 'LOG-' + String(idx + 1).padStart(5, '0'),
        produk_id: p.id,
        nama_produk: p.nama_produk,
        jenis: ev.jenis,
        jumlah: ev.qty,
        keterangan: ev.ket,
        tanggal: at.toISOString(),
        stok_sebelum: before,
        stok_sesudah: after,
        referensi: ev.ref
      };
      logs.push(log);
      const key = R.dateKey(at);
      if (!endOfDay[p.id]) endOfDay[p.id] = {};
      endOfDay[p.id][key] = after;
    });

    products.forEach(function (p) {
      p.stok = targetStock[p.id];
      p.updated_at = nowIso();
    });

    logs.sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); });

    // Stok harian 8 hari terakhir, direkonsiliasi dari stok_log.
    const stokHarian = [];
    for (let d = 7; d >= 0; d--) {
      const day = U.localDateKey(U.addDays(new Date(), -d));
      products.forEach(function (p) {
        const dayLogs = logs.filter(function (l) { return l.produk_id === p.id && R.dateKey(l.tanggal) === day; });
        const masuk = dayLogs.filter(function (l) { return l.jenis === 'masuk'; }).reduce(function (s, l) { return s + Number(l.jumlah); }, 0);
        const keluar = dayLogs.filter(function (l) { return l.jenis === 'keluar'; }).reduce(function (s, l) { return s + Number(l.jumlah); }, 0);
        let sisa = endOfDay[p.id] && endOfDay[p.id][day] !== undefined ? endOfDay[p.id][day] : null;
        if (sisa === null) {
          // Hari tanpa transaksi: cari stok akhir hari terakhir sebelum tanggal ini.
          const before = logs.filter(function (l) { return l.produk_id === p.id && R.dateKey(l.tanggal) < day; });
          sisa = before.length ? Number(before[0].stok_sesudah) : Number(p.stok);
        }
        stokHarian.push({
          id: 'SH-' + day + '-' + p.id,
          tanggal: day,
          produk_id: p.id,
          stok_awal_hari: Math.max(0, sisa - masuk + keluar),
          masuk_hari: masuk,
          keluar_hari: keluar,
          sisa: sisa,
          updated_at: nowIso()
        });
      });
    }

    // Poin hanya diberikan untuk pesanan yang sudah Tiba di Lokasi.
    const poinLog = [];
    let pointCounter = 0;
    orders.slice().sort(function (a, b) { return new Date(a.tanggal) - new Date(b.tanggal); }).forEach(function (o) {
      if (o.status !== 'Tiba di Lokasi') return;
      const cust = customers.find(function (c) { return c.id === o.pelanggan_id; });
      if (!cust) return;
      const base = Math.max(0, Number(o.total_bayar) - Number(o.ongkir));
      const poin = R.pointsFor(base, settings.poin_per_rupiah);
      const before = Number(cust.poin || 0);
      cust.poin = before + poin;
      o.poin_didapat = poin;
      o.poin_diberikan = true;
      pointCounter++;
      poinLog.push({
        id: 'PL-' + String(pointCounter).padStart(4, '0'),
        pelanggan_id: cust.id,
        jenis: 'masuk',
        jumlah: poin,
        saldo_sebelum: before,
        saldo_sesudah: cust.poin,
        keterangan: 'Poin pesanan ' + o.nota_id,
        referensi: o.nota_id,
        tanggal: o.tiba_at || o.tanggal
      });
    });

    orders.forEach(function (o) {
      const cust = customers.find(function (c) { return c.id === o.pelanggan_id; });
      if (cust) cust.total_belanja = Number(cust.total_belanja || 0) + Number(o.total_bayar || 0);
    });

    orders.forEach(function (o) {
      o.items.forEach(function (it) {
        details.push({
          id: 'DTL-' + o.nota_id + '-' + (details.length + 1),
          nota_id: o.nota_id,
          pelanggan_id: o.pelanggan_id,
          produk_id: it.produk_id,
          nama_produk: it.nama_produk,
          jumlah: it.jumlah,
          harga_satuan: it.harga_satuan,
          subtotal: it.harga_satuan * it.jumlah
        });
      });
    });

    const voucherKatalog = clone(R.VOUCHER_SEED).map(function (v) {
      v.created_at = nowIso();
      v.updated_at = nowIso();
      return v;
    });

    const voucherPelanggan = [];
    // Siti sudah menukar satu voucher (contoh tampilan "Voucher Saya").
    const siti = customers.find(function (c) { return c.id === 'C001'; });
    const v1 = voucherKatalog[0];
    if (siti && siti.poin >= v1.poin_dibutuhkan) {
      const before = Number(siti.poin);
      siti.poin = before - v1.poin_dibutuhkan;
      const tglTukar = dateMinus(5, 0, 0);
      const kode = 'VG-DEMO-1001';
      voucherPelanggan.push({
        id: kode,
        kode: kode,
        pelanggan_id: siti.id,
        katalog_id: v1.id,
        status: 'tersedia',
        tgl_tukar: tglTukar.toISOString(),
        tgl_kedaluwarsa: new Date(tglTukar.getTime() + v1.masa_berlaku_hari * 86400000).toISOString(),
        nota_pakai: '',
        created_at: tglTukar.toISOString(),
        updated_at: tglTukar.toISOString()
      });
      poinLog.push({
        id: 'PL-' + String(++pointCounter).padStart(4, '0'),
        pelanggan_id: siti.id,
        jenis: 'keluar',
        jumlah: v1.poin_dibutuhkan,
        saldo_sebelum: before,
        saldo_sesudah: siti.poin,
        keterangan: 'Tukar ' + v1.nama,
        referensi: kode,
        tanggal: tglTukar.toISOString()
      });
    }

    const alerts = [
      { id: 'AL01', pelanggan_id: 'C002', produk_id: 'P020', telepon: '081234567802', nama: 'Budi Santoso', status: 'menunggu', created_at: dateMinus(2, 0, 0).toISOString(), updated_at: dateMinus(2, 0, 0).toISOString() },
      { id: 'AL02', pelanggan_id: 'C008', produk_id: 'P019', telepon: '081234567808', nama: 'Maya Puspita', status: 'menunggu', created_at: dateMinus(1, 0, 0).toISOString(), updated_at: dateMinus(1, 0, 0).toISOString() }
    ];

    const routines = [
      { id: 'RT01', pelanggan_id: 'C001', nama: 'Belanja Bulanan', items: [{ produk_id: 'P001', jumlah: 2 }, { produk_id: 'P002', jumlah: 2 }, { produk_id: 'P003', jumlah: 4 }], created_at: dateMinus(10, 0, 0).toISOString(), updated_at: dateMinus(2, 0, 0).toISOString() }
    ];

    const bons = [
      { id: 'BON-1001', pelanggan_id: 'C004', nota_id: orders[14] ? orders[14].nota_id : '', total: 150000, sisa: 50000, status: 'sebagian', jatuh_tempo: isoDayOffset(5, 12, 0), keterangan: 'Sisa bon belanja minggu lalu', created_at: dateMinus(9, 0, 0).toISOString(), updated_at: dateMinus(1, 0, 0).toISOString() }
    ];
    const bonBayar = [
      { id: 'BB-1001', bon_id: 'BON-1001', jumlah: 100000, tanggal: dateMinus(1, 0, 0).toISOString(), keterangan: 'Cicilan pertama', created_at: dateMinus(1, 0, 0).toISOString() }
    ];

    const kodePromo = [
      { id: 'KP01', kode: 'HEMAT10', tipe: 'persen', nilai: 10, min_belanja: 50000, mulai: isoDayOffset(-10, 0, 0), selesai: isoDayOffset(20, 23, 59), kuota: 100, terpakai: 3, aktif: true, created_at: nowIso() },
      { id: 'KP02', kode: 'ONGKIR8RB', tipe: 'nominal', nilai: 8000, min_belanja: 0, mulai: isoDayOffset(-10, 0, 0), selesai: isoDayOffset(20, 23, 59), kuota: 0, terpakai: 7, aktif: true, created_at: nowIso() }
    ];

    return {
      produk: products,
      kategori: clone(KATEGORI),
      pelanggan: customers,
      pesanan: orders,
      pesanan_detail: details,
      transaksi: transactions,
      stok_log: logs,
      promo: promo,
      zona_ongkir: clone(R.ZONA_SEED),
      voucher_katalog: voucherKatalog,
      voucher_pelanggan: voucherPelanggan,
      poin_log: poinLog,
      stok_harian: stokHarian,
      pengaturan: Object.keys(settings).map(function (key) {
        return { key: key, nilai: settings[key], updated_at: nowIso() };
      }),
      bon: bons,
      bon_bayar: bonBayar,
      stok_alert: alerts,
      rutinitas: routines,
      kode_promo: kodePromo,
      backup_log: [],
      meta: { created_at: nowIso(), version: 4, versi_stok: 1, stok_diperbarui: nowIso(), backup_terakhir: '' }
    };
  }

  W.MockSeed = { buildSeed: buildSeed, BACKUP_KEY: BACKUP_KEY, KATEGORI: KATEGORI };
})(window.WGK = window.WGK || {});
