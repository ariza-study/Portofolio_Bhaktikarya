/* ==========================================================================
   Aturan bisnis bersama (dipakai MOCK, UI, dan unit test)
   --------------------------------------------------------------------------
   File ini murni perhitungan: tanpa DOM dan tanpa akses jaringan.
   Backend Apps Script memiliki salinan aturan yang sama di Code.gs agar
   angka uang selalu dihitung ulang di server.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WGK = root.WGK || {};
  root.WGK.Rules = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var R = {};

  R.DEFAULTS = {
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

  R.ZONA_SEED = [
    { id: 'Z01', kelurahan: 'Cilangkap', kecamatan: 'Tapos', jarak_km: 1.2, tarif: 0, aktif: true },
    { id: 'Z02', kelurahan: 'Tapos', kecamatan: 'Tapos', jarak_km: 2.8, tarif: 12000, aktif: true },
    { id: 'Z03', kelurahan: 'Sukamaju Baru', kecamatan: 'Tapos', jarak_km: 3.4, tarif: 15000, aktif: true },
    { id: 'Z04', kelurahan: 'Jatijajar', kecamatan: 'Tapos', jarak_km: 4.2, tarif: 18000, aktif: true },
    { id: 'Z05', kelurahan: 'Cimpaeun', kecamatan: 'Tapos', jarak_km: 5.4, tarif: 22000, aktif: true },
    { id: 'Z06', kelurahan: 'Kalisuren', kecamatan: 'Tapos', jarak_km: 6.1, tarif: 25000, aktif: true },
    { id: 'Z07', kelurahan: 'Lainnya', kecamatan: 'Tapos', jarak_km: 8, tarif: 30000, aktif: true }
  ];

  R.VOUCHER_SEED = [
    { id: 'V01', nama: 'Voucher Belanja Rp10.000', poin_dibutuhkan: 100, tipe: 'nominal', nilai: 10000, min_belanja: 100000, masa_berlaku_hari: 30, aktif: true },
    { id: 'V02', nama: 'Voucher Belanja Rp30.000', poin_dibutuhkan: 250, tipe: 'nominal', nilai: 30000, min_belanja: 250000, masa_berlaku_hari: 30, aktif: true },
    { id: 'V03', nama: 'Voucher Belanja Rp75.000', poin_dibutuhkan: 500, tipe: 'nominal', nilai: 75000, min_belanja: 500000, masa_berlaku_hari: 30, aktif: true }
  ];

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }
  R.num = num;

  R.round2 = function (v) {
    return Math.round(num(v) * 100) / 100;
  };

  R.roundRupiah = function (v) {
    return Math.round(num(v));
  };

  R.mergeSettings = function (settings) {
    var out = {};
    Object.keys(R.DEFAULTS).forEach(function (key) { out[key] = R.DEFAULTS[key]; });
    Object.keys(settings || {}).forEach(function (key) {
      if (settings[key] !== undefined && settings[key] !== null && settings[key] !== '') out[key] = settings[key];
    });
    ['radius_gratis_km', 'min_belanja_gratis_ongkir', 'faktor_jalan', 'maks_jarak_antar_km',
      'tarif_dalam_radius', 'tarif_per_km', 'toko_lat', 'toko_lng', 'poin_per_rupiah', 'low_stock'
    ].forEach(function (key) { out[key] = num(out[key]); });
    out.toko_buka = out.toko_buka === true || out.toko_buka === 'true' || out.toko_buka === 'TRUE' || out.toko_buka === 1 || out.toko_buka === '1';
    return out;
  };

  /* ----------------------------- Tanggal --------------------------------- */
  R.dateKey = function (value) {
    var d = value instanceof Date ? value : new Date(value || Date.now());
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  R.isActiveWindow = function (start, end, now) {
    var t = (now ? new Date(now) : new Date()).getTime();
    if (start) {
      var s = new Date(start).getTime();
      if (!isNaN(s) && t < s) return false;
    }
    if (end) {
      var e = new Date(end);
      if (!isNaN(e.getTime())) {
        // "selesai" berupa tanggal dianggap berlaku sampai akhir hari itu.
        if (String(end).length <= 10) e.setHours(23, 59, 59, 999);
        if (t > e.getTime()) return false;
      }
    }
    return true;
  };

  R.daysLeftLabel = function (end, now) {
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
  };

  /* ------------------------------ Promo ---------------------------------- */
  R.promoDiscount = function (harga, promo) {
    if (!promo) return 0;
    var base = num(harga);
    var nilai = num(promo.nilai);
    if (String(promo.tipe).toLowerCase() === 'persen') {
      return Math.min(base, Math.round(base * Math.min(Math.max(nilai, 0), 100) / 100));
    }
    return Math.min(base, Math.max(0, Math.round(nilai)));
  };

  R.activePromoFor = function (produkId, promos, now, harga) {
    var best = null;
    var bestDisc = -1;
    (promos || []).forEach(function (promo) {
      if (String(promo.produk_id) !== String(produkId)) return;
      if (promo.aktif === false || promo.aktif === 'false') return;
      if (!R.isActiveWindow(promo.mulai, promo.selesai, now)) return;
      var disc = R.promoDiscount(harga === undefined ? 100 : harga, promo);
      if (!best || disc > bestDisc) {
        best = Object.assign({}, promo);
        bestDisc = disc;
      }
    });
    return best;
  };

  R.promoBadge = function (promo) {
    if (!promo) return '';
    if (String(promo.tipe).toLowerCase() === 'persen') return '-' + num(promo.nilai) + '%';
    return 'Hemat ' + Math.round(num(promo.nilai) / 1000) + 'rb';
  };

  /**
   * Harga yang dipakai pelanggan.
   * - Pelanggan warung/reseller memakai harga_reseller (bila ada).
   * - Promo dihitung dari harga normal; pelanggan selalu mendapat harga terendah.
   */
  R.priceFor = function (produk, promos, customer, now) {
    var harga = num(produk && produk.harga);
    var reseller = num(produk && produk.harga_reseller);
    var promo = R.activePromoFor(produk && produk.id, promos, now, harga);
    var promoDisc = promo ? R.promoDiscount(harga, promo) : 0;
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
        badge: R.promoBadge(promo),
        berakhir: R.daysLeftLabel(promo.selesai, now)
      } : null,
      tipe_harga: isReseller ? 'warung' : (promo ? 'promo' : 'normal')
    };
  };

  R.enrichProduct = function (produk, promos, customer, now) {
    var price = R.priceFor(produk, promos, customer, now);
    return Object.assign({}, produk, price);
  };

  R.activePromoProducts = function (produkList, promos, customer, now) {
    return (produkList || []).filter(function (p) {
      return p.aktif !== false && R.activePromoFor(p.id, promos, now);
    }).map(function (p) {
      return R.enrichProduct(p, promos, customer, now);
    }).filter(function (p) {
      return p.promo && p.harga_efektif < p.harga_normal;
    }).sort(function (a, b) {
      return b.total_diskon - a.total_diskon;
    });
  };

  /* ------------------------------ Jarak ---------------------------------- */
  R.haversineKm = function (lat1, lon1, lat2, lon2) {
    var a = [lat1, lon1, lat2, lon2].map(Number);
    if (a.some(function (v) { return !isFinite(v); })) return null;
    var toRad = function (d) { return d * Math.PI / 180; };
    var Rearth = 6371;
    var dLat = toRad(a[2] - a[0]);
    var dLon = toRad(a[3] - a[1]);
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(a[0])) * Math.cos(toRad(a[2])) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * Rearth * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  };

  R.roadKm = function (straightKm, faktor) {
    if (straightKm === null || straightKm === undefined || !isFinite(Number(straightKm))) return null;
    return R.round2(Number(straightKm) * (num(faktor) || 1));
  };

  R.distanceInfo = function (opts) {
    var o = opts || {};
    var settings = R.mergeSettings(o.settings);
    if (o.lat !== undefined && o.lat !== null && o.lat !== '' && o.lng !== undefined && o.lng !== null && o.lng !== '') {
      var straight = R.haversineKm(settings.toko_lat, settings.toko_lng, o.lat, o.lng);
      if (straight !== null) {
        return {
          sumber: 'koordinat',
          jarak_garis_km: R.round2(straight),
          jarak_km: R.roadKm(straight, settings.faktor_jalan)
        };
      }
    }
    if (o.zona && num(o.zona.jarak_km) > 0) {
      return {
        sumber: 'zona',
        jarak_garis_km: null,
        jarak_km: R.round2(o.zona.jarak_km),
        zona: o.zona
      };
    }
    return { sumber: 'tidak_ada', jarak_km: null, jarak_garis_km: null };
  };

  /**
   * Hitung ongkir dari jarak (km) berdasarkan aturan:
   *  - Jarak <= 2 km = Rp 0 (gratis).
   *  - Melebihi 2 km: dikenakan Rp 5.000 / km tambahan (dibulatkan ke atas).
   *  - Rumus: Ongkir = Jarak <= 2 ? 0 : Math.ceil(Jarak - 2) * 5000.
   */
  R.calculateDistanceShipping = function (jarakKm, settings) {
    var s = R.mergeSettings(settings);
    var jarak = jarakKm === null || jarakKm === undefined || jarakKm === '' ? 0 : R.round2(jarakKm);
    var radius = s.radius_gratis_km || 2;
    var rate = s.tarif_per_km || 5000;
    var base = s.tarif_dalam_radius != null ? s.tarif_dalam_radius : 0;
    if (jarak <= radius) return base;
    return base + Math.ceil(jarak - radius) * rate;
  };

  /**
   * Hitung ongkir dari jarak (km) dan subtotal setelah promo.
   * Aturan:
   *  - ambil di toko selalu gratis.
   *  - jarak <= radius DAN (belanja >= minimum ATAU tarif_dalam_radius == 0) -> gratis.
   *  - jarak <= radius tetapi belanja kurang dan tarif_dalam_radius > 0 -> tarif dalam radius.
   *  - jarak > radius -> tarif zona bila tersedia, atau tarif dasar + tarif per km.
   *  - jarak > maksimum -> tidak diantar, tawarkan ambil di toko.
   */
  R.quoteForDistance = function (jarakKm, subtotalAfterPromo, settings, zona) {
    var s = R.mergeSettings(settings);
    var subtotal = Math.max(0, num(subtotalAfterPromo));
    var jarak = jarakKm === null || jarakKm === undefined || jarakKm === '' ? null : R.round2(jarakKm);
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
    if (within && (enough || s.tarif_dalam_radius === 0)) {
      return {
        ongkir: 0, gratis: true, jarak_km: jarak, kurang_belanja: 0,
        gratis_potensi: true, alasan: 'Gratis ongkir: jarak ' + jarak + ' km (≤ ' + s.radius_gratis_km + ' km).'
      };
    }
    var tarif;
    if (jarak <= s.radius_gratis_km) {
      tarif = s.tarif_dalam_radius;
    } else if (zona && num(zona.tarif) > 0 && s.tarif_dalam_radius > 0) {
      tarif = num(zona.tarif);
    } else {
      tarif = (s.tarif_dalam_radius || 0) + Math.ceil(jarak - s.radius_gratis_km) * s.tarif_per_km;
    }
    var isGratis = Math.round(tarif) === 0;
    return {
      ongkir: Math.round(tarif),
      gratis: isGratis,
      jarak_km: jarak,
      kurang_belanja: within ? Math.max(0, s.min_belanja_gratis_ongkir - subtotal) : 0,
      gratis_potensi: within,
      alasan: within
        ? (isGratis ? 'Gratis ongkir dalam radius ' + s.radius_gratis_km + ' km.' : 'Belanja Rp ' + Math.max(0, s.min_belanja_gratis_ongkir - subtotal) + ' lagi untuk gratis ongkir.')
        : 'Jarak ' + jarak + ' km (melebihi ' + s.radius_gratis_km + ' km dikenakan Rp ' + (s.tarif_per_km || 5000) + '/km).'
    };
  };

  R.quoteShipping = function (opts) {
    var o = opts || {};
    var settings = R.mergeSettings(o.settings);
    if (String(o.metode || '').toLowerCase() === 'ambil') {
      return {
        ongkir: 0, gratis: true, jarak_km: null, metode: 'ambil', gratis_potensi: false,
        kurang_belanja: 0, alasan: 'Ambil di toko, tidak ada ongkir.'
      };
    }
    var dist = o.jarak_km !== undefined && o.jarak_km !== null && o.jarak_km !== ''
      ? { jarak_km: R.round2(o.jarak_km), sumber: 'manual' }
      : R.distanceInfo({ lat: o.lat, lng: o.lng, zona: o.zona, settings: settings });
    var quote = R.quoteForDistance(dist.jarak_km, o.subtotal_setelah_promo, settings, o.zona);
    quote.metode = 'antar';
    quote.sumber_jarak = dist.sumber;
    quote.jarak_garis_km = dist.jarak_garis_km !== undefined ? dist.jarak_garis_km : null;
    return quote;
  };

  /* ----------------------------- Voucher --------------------------------- */
  R.voucherDiscount = function (voucher, subtotalAfterPromo) {
    if (!voucher) return 0;
    var subtotal = Math.max(0, num(subtotalAfterPromo));
    var nilai = num(voucher.nilai);
    var disc = String(voucher.tipe).toLowerCase() === 'persen'
      ? Math.round(subtotal * Math.min(Math.max(nilai, 0), 100) / 100)
      : Math.round(nilai);
    return Math.max(0, Math.min(subtotal, disc));
  };

  R.validateVoucher = function (opts) {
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
    if (v.tgl_kedaluwarsa && !R.isActiveWindow('', v.tgl_kedaluwarsa, now)) {
      return { ok: false, alasan: 'Voucher sudah kedaluwarsa.' };
    }
    if (!R.isActiveWindow(catalog.mulai, catalog.selesai, now)) {
      return { ok: false, alasan: 'Voucher belum berlaku atau sudah berakhir.' };
    }
    var min = num(catalog.min_belanja !== undefined ? catalog.min_belanja : v.min_belanja);
    if (subtotal < min) {
      return {
        ok: false,
        alasan: 'Minimal belanja Rp ' + min + ' untuk memakai voucher ini. Belanja Anda Rp ' + subtotal + '.'
      };
    }
    return { ok: true, diskon: R.voucherDiscount(catalog, subtotal) };
  };

  /* ------------------------------ Poin ----------------------------------- */
  R.pointsFor = function (baseAmount, perRupiah) {
    var per = num(perRupiah) || 10000;
    return Math.max(0, Math.floor(Math.max(0, num(baseAmount)) / per));
  };

  R.nextVoucherProgress = function (poin, katalog) {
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
  };

  /* ---------------------------- Stok ------------------------------------- */
  R.stockStatus = function (stok, lowStock) {
    var s = num(stok);
    var low = num(lowStock) || 10;
    if (s <= 0) return { label: 'Habis', key: 'habis', className: 'stock-out', text: 'Barang Habis' };
    if (s <= low) return { label: 'Menipis', key: 'menipis', className: 'stock-low', text: 'Sisa ' + s };
    return { label: 'Aman', key: 'aman', className: 'stock-ok', text: 'Sisa ' + s };
  };

  R.stockHint = function (stok) {
    var s = num(stok);
    if (s <= 0) return 'Barang habis';
    if (s <= 5) return 'Tinggal ' + s + ', buruan!';
    return 'Sisa ' + s;
  };

  /* --------------------------- Pencarian -------------------------------- */
  R.normalizeText = function (text) {
    return String(text || '').toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  };

  R.levenshtein = function (a, b) {
    var s = String(a || '');
    var t = String(b || '');
    if (s === t) return 0;
    if (!s.length) return t.length;
    if (!t.length) return s.length;
    var prev = [];
    for (var j = 0; j <= t.length; j++) prev[j] = j;
    for (var i = 1; i <= s.length; i++) {
      var cur = [i];
      for (var k = 1; k <= t.length; k++) {
        cur[k] = Math.min(
          prev[k] + 1,
          cur[k - 1] + 1,
          prev[k - 1] + (s.charAt(i - 1) === t.charAt(k - 1) ? 0 : 1)
        );
      }
      prev = cur;
    }
    return prev[t.length];
  };

  R.searchScore = function (produk, query) {
    var q = R.normalizeText(query);
    if (!q) return 1;
    var name = R.normalizeText(produk.nama_produk);
    var alias = R.normalizeText(produk.alias || produk.nama_alias || '');
    var cat = R.normalizeText(produk.kategori_nama || '');
    var desc = R.normalizeText(produk.deskripsi || '');
    var haystack = name + ' ' + alias + ' ' + cat + ' ' + desc;
    var tokens = q.split(' ');
    var score = 0;
    var allMatched = true;

    tokens.forEach(function (token) {
      if (!token) return;
      if (name.indexOf(token) !== -1) { score += 12; return; }
      if (alias.indexOf(token) !== -1) { score += 10; return; }
      if (cat.indexOf(token) !== -1) { score += 5; return; }
      if (haystack.indexOf(token) !== -1) { score += 3; return; }

      var words = (name + ' ' + alias).split(' ');
      var matched = false;
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (!w) continue;
        if (token.length >= 4 && w.length >= 3 && w.indexOf(token) === 0) { score += 4; matched = true; break; }
        if (token.length >= 4 && w.length >= 4 && R.levenshtein(token, w) <= 1) { score += 3; matched = true; break; }
      }
      if (!matched) allMatched = false;
    });

    return allMatched ? score : 0;
  };

  R.searchProducts = function (list, query) {
    var q = String(query || '').trim();
    var scored = (list || []).map(function (p) {
      return { produk: p, score: R.searchScore(p, q) };
    }).filter(function (x) { return x.score > 0; });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return num(b.produk.penjualan) - num(a.produk.penjualan);
    });
    return scored.map(function (x) { return x.produk; });
  };

  /* ---------------------------- Format Jam ------------------------------- */
  R.formatTimeHHmm = function (val, fallback) {
    if (!val) return fallback || '07:30';
    var str = String(val).trim();
    if (str.indexOf('T') !== -1 || str.indexOf('-') !== -1) {
      try {
        var d = new Date(str);
        if (!isNaN(d.getTime())) {
          var hours = (d.getUTCHours() + 7) % 24;
          var mins = d.getUTCMinutes();
          return (hours < 10 ? '0' : '') + hours + ':' + (mins < 10 ? '0' : '') + mins;
        }
      } catch (e) {}
    }
    var m = str.match(/(\d{1,2})[:.](\d{2})/);
    if (m) {
      var h = parseInt(m[1], 10);
      return (h < 10 ? '0' : '') + h + ':' + m[2];
    }
    return fallback || '07:30';
  };

  /* ---------------------------- Toko buka -------------------------------- */
  R.storeOpen = function (settings, now) {
    var s = R.mergeSettings(settings);
    var jamBukaStr = R.formatTimeHHmm(s.jam_buka, '07:30');
    var jamTutupStr = R.formatTimeHHmm(s.jam_tutup, '18:00');

    if (s.toko_buka === false || s.toko_buka === 'false' || s.toko_buka === 0) {
      return { buka: false, pesan: 'Toko sedang tutup sementara. Pesanan tetap bisa dibuat dan diproses saat toko buka pukul ' + jamBukaStr + ' WIB.' };
    }
    var d = now ? new Date(now) : new Date();
    var cur = d.getHours() * 60 + d.getMinutes();
    var parse = function (t) {
      var p = t.split(':');
      return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
    };
    var open = parse(jamBukaStr);
    var close = parse(jamTutupStr);
    if (cur < open || cur >= close) {
      return { buka: false, pesan: 'Toko tutup (Jam operasional: ' + jamBukaStr + ' – ' + jamTutupStr + ' WIB). Pesanan diproses besok pukul ' + jamBukaStr + ' WIB.' };
    }
    return { buka: true, pesan: '' };
  };

  /* ------------------- Kode promo umum (bukan voucher poin) -------------- */
  R.validatePromoCode = function (opts) {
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
    if (!R.isActiveWindow(found.mulai, found.selesai, o.now)) {
      return { ok: false, alasan: 'Kode promo belum berlaku atau sudah berakhir.' };
    }
    var subtotal = Math.max(0, num(o.subtotal_setelah_promo));
    var min = num(found.min_belanja);
    if (subtotal < min) {
      return { ok: false, alasan: 'Minimal belanja ' + R.formatRupiah(min) + ' untuk kode promo ini.' };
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
  };

  /* ---------------------------- Stok harian ------------------------------ */
  /**
   * Ringkas pergerakan stok satu hari dari stok_log.
   * Dipakai server dan mock agar angka "Masuk/Keluar" selalu rekonsiliasi.
   */
  R.stockDaySummary = function (logs, produkId, stokSekarang, tanggal) {
    var key = tanggal || R.dateKey(new Date());
    var masuk = 0;
    var keluar = 0;
    (logs || []).forEach(function (log) {
      if (String(log.produk_id) !== String(produkId)) return;
      if (R.dateKey(log.tanggal) !== key) return;
      var j = num(log.jumlah);
      if (String(log.jenis).toLowerCase() === 'masuk') masuk += j;
      else if (String(log.jenis).toLowerCase() === 'keluar') keluar += j;
    });
    var sisa = Math.max(0, num(stokSekarang));
    var awal = Math.max(0, sisa - masuk + keluar);
    return { stok_awal_hari: awal, masuk_hari: masuk, keluar_hari: keluar, sisa: sisa };
  };

  R.stockLiveStatus = function (stok, lowStock) {
    var st = R.stockStatus(stok, lowStock);
    return st.label;
  };

  /* ----------------------- Status pesanan & pembatalan ------------------- */
  R.isCancelStatus = function (status) {
    return String(status || '').toLowerCase() === 'dibatalkan' ||
      String(status || '').toLowerCase() === 'dikembalikan';
  };

  R.canTransition = function (from, to) {
    if (R.isCancelStatus(to)) return !R.isCancelStatus(from);
    if (R.isCancelStatus(from)) return false;
    var order = ['Diterima', 'Dikemas', 'Dalam Kurir', 'Tiba di Lokasi'];
    var a = order.indexOf(from);
    var b = order.indexOf(to);
    if (a === -1 || b === -1) return false;
    return b >= a;
  };

  /* ---------------------------- Ringkasan -------------------------------- */

  R.totals = function (opts) {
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
  };

  R.freeShippingProgress = function (subtotal, settings) {
    var s = R.mergeSettings(settings);
    var sub = Math.max(0, num(subtotal));
    var min = s.min_belanja_gratis_ongkir;
    return {
      kurang: Math.max(0, min - sub),
      persen: min ? Math.min(100, Math.round(sub / min * 100)) : 100,
      memenuhi: sub >= min,
      minimum: min
    };
  };

  R.formatRupiah = function (value) {
    return 'Rp ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num(value));
  };

  R.whatsappLink = function (phone, text) {
    var p = String(phone || '').replace(/[^\d]/g, '');
    if (p.indexOf('0') === 0) p = '62' + p.slice(1);
    return 'https://wa.me/' + p + '?text=' + encodeURIComponent(String(text || ''));
  };

  return R;
});
