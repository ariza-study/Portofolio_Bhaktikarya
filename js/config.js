/* ==========================================================================
   Warung Grosir Bhakti Karya — Konfigurasi Frontend
   --------------------------------------------------------------------------
   API_URL terisi -> aplikasi memakai Google Apps Script Web App (Spreadsheet).
   ========================================================================== */
window.WGK = window.WGK || {};

window.WGK.CONFIG = {
  /* URL Web App Google Apps Script dari Database_Bhaktikarya Anda */
  API_URL: 'https://script.google.com/macros/s/AKfycbzfUfPunavNnj7DswqKkqfyVcQCp9Es_CHj68erGPduTTqJaC4rE4c-VflGxAqkLAXmNA/exec',

  /* Mode demo (localStorage). Otomatis aktif jika URL kosong atau parameter ?demo=1 */
  DEMO_MODE: (typeof window !== 'undefined' && window.location && /[?&]demo=1\b/.test(window.location.search)) || false,

  /* PIN gerbang konsol admin (lapisan UI). Ganti sebelum digunakan. */
  ADMIN_PIN: '1234',

  /* Kunci API admin. HARUS sama dengan ADMIN_KEY di apps-script/Code.gs. */
  ADMIN_KEY: 'WGK-ADMIN-2026',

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
    jam_buka: 'Setiap hari, 07.30–18.00 WIB',
    maps: 'https://maps.app.goo.gl/oQD955KTAzeFj8sV7'
  },

  /* Pengaturan operasional toko, jarak, dan perhitungan ongkir */
  SETTINGS: {
    toko_lat: -6.4025,
    toko_lng: 106.8640,
    radius_gratis_km: 2,
    min_belanja_gratis_ongkir: 100000,
    faktor_jalan: 1.3,
    maks_jarak_antar_km: 25,
    tarif_dalam_radius: 0,
    tarif_per_km: 5000, // Rp 5.000 per KM tambahan di atas 2 KM
    toko_buka: true,
    jam_buka: '07:30',
    jam_tutup: '18:00',
    poin_per_rupiah: 10000,
    low_stock: 10
  },

  PAYMENTS: {
    qris: {
      enabled: true,
      label: 'QRIS Instant',
      description: 'Barcode dinamis EMV TLV + CRC16 dengan nominal otomatis'
    },
    transfer: {
      enabled: true,
      label: 'Transfer Bank (BCA / Mandiri / BRI)',
      banks: [
        { bank: 'BCA', rekening: '8410928371', an: 'Warung Bhakti Karya / Budi Santoso' },
        { bank: 'Mandiri', rekening: '1570008927163', an: 'Warung Bhakti Karya / Budi Santoso' },
        { bank: 'BRI', rekening: '034101002938531', an: 'Warung Bhakti Karya / Budi Santoso' }
      ]
    },
    ewallet: {
      enabled: true,
      label: 'E-Wallet (GoPay, OVO, Dana, ShopeePay)',
      wallets: [
        { name: 'GoPay', nomor: '0812-3456-7890', an: 'Warung Bhakti Karya' },
        { name: 'OVO', nomor: '0812-3456-7890', an: 'Warung Bhakti Karya' },
        { name: 'DANA', nomor: '0812-3456-7890', an: 'Warung Bhakti Karya' },
        { name: 'ShopeePay', nomor: '0812-3456-7890', an: 'Warung Bhakti Karya' }
      ]
    },
    cod: {
      enabled: true,
      label: 'COD (Bayar di Tempat)',
      description: 'Bayar tunai kepada kurir saat pesanan sampai'
    }
  },

  POLL_STOCK_INTERVAL: 7000,
  POLL_STOCK_INTERVAL_MAX: 60000,
  TRACK_POLL_INTERVAL: 10000,

  FONT_SIZES: [100, 125, 150],

  CART_KEY: 'wgk_cart_v2',
  PROFILE_KEY: 'wgk_profile_v2',
  ORDERS_KEY: 'wgk_orders_v2',
  DEMO_DB_KEY: 'wgk_demo_db_v4',
  SESSION_ADMIN_KEY: 'wgk_admin_session_v2',
  FONT_KEY: 'wgk_font_scale_v1',
  TOUR_KEY: 'wgk_tour_done_v1',
  ROUTINE_KEY: 'wgk_routines_v1',
  REQUEST_KEY: 'wgk_checkout_request_v1',

  ORDER_STATUSES: ['Diterima', 'Dikemas', 'Dalam Kurir', 'Tiba di Lokasi'],
  CANCEL_STATUSES: ['Dibatalkan', 'Dikembalikan']
};

/* API_URL terisi berarti mode live, kecuali ?demo=1 diminta secara eksplisit. */
window.WGK.CONFIG.DEMO_MODE = /[?&]demo=1\b/.test(window.location.search) || !window.WGK.CONFIG.API_URL;