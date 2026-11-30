/* ==========================================================================
   Mock Database — Checkout & pesanan (dihitung ulang dari aturan server)
   ========================================================================== */
(function (W) {
  'use strict';

  const U = W.U;
  const R = W.Rules;
  const DB = W.MockDB;
  const H = DB._h;
  const clone = H.clone;
  const nowIso = H.nowIso;

  function orderResult(db, order) {
    return {
      nota_id: order.nota_id,
      request_id: order.request_id,
      tanggal: order.created_at,
      status: order.status,
      metode_kirim: order.metode_kirim,
      metode_bayar: order.metode_bayar,
      metode_asal: order.metode_asal || order.metode_bayar,
      bank_pilihan: order.bank_pilihan || '',
      ewallet_pilihan: order.ewallet_pilihan || '',
      sumber: order.sumber,
      subtotal: Number(order.subtotal || 0),
      diskon_promo: Number(order.diskon_promo || 0),
      diskon_reseller: Number(order.diskon_reseller || 0),
      subtotal_setelah_promo: Number(order.subtotal_setelah_promo || 0),
      voucher_kode: order.voucher_kode || '',
      voucher_diskon: Number(order.voucher_diskon || 0),
      kode_promo: order.kode_promo || '',
      diskon_kode: Number(order.diskon_kode || 0),
      ongkir: Number(order.ongkir || 0),
      ongkir_gratis: !!order.ongkir_gratis,
      jarak_km: order.jarak_km === undefined ? null : order.jarak_km,
      kurang_belanja: Number(order.kurang_belanja || 0),
      gratis_potensi: !!order.gratis_potensi,
      total_bayar: Number(order.total_bayar || 0),
      poin_didapat: Number(order.poin_didapat || 0),
      estimasi_poin: Number(order.poin_didapat || R.pointsFor(Number(order.total_bayar || 0) - Number(order.ongkir || 0), H.settingsOf(db).poin_per_rupiah)),
      pembayaran_status: order.pembayaran_status,
      qr_payload: order.qr_payload,
      catatan: order.catatan,
      toko_tutup: !!order.toko_tutup,
      toko_pesan: order.toko_pesan || '',
      pelanggan: clone(db.pelanggan.find(function (c) { return c.id === order.pelanggan_id; }) || {}),
      items: (order.items || db.pesanan_detail.filter(function (d) { return d.nota_id === order.nota_id; })).map(function (it) {
        return Object.assign({}, it);
      }),
      is_new_customer: !!order.is_new_customer
    };
  }

  function awardPoints(db, order) {
    if (!order || order.poin_diberikan || R.isCancelStatus(order.status)) return 0;
    const customer = db.pelanggan.find(function (c) { return c.id === order.pelanggan_id; });
    if (!customer) return 0;
    const settings = H.settingsOf(db);
    const base = Math.max(0, Number(order.total_bayar || 0) - Number(order.ongkir || 0));
    const poin = R.pointsFor(base, settings.poin_per_rupiah);
    const before = Number(customer.poin || 0);
    customer.poin = before + poin;
    customer.updated_at = nowIso();
    order.poin_didapat = poin;
    order.poin_diberikan = true;
    if (poin > 0) {
      db.poin_log.push({
        id: 'PL-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 99),
        pelanggan_id: customer.id,
        jenis: 'masuk',
        jumlah: poin,
        saldo_sebelum: before,
        saldo_sesudah: customer.poin,
        keterangan: 'Poin pesanan ' + order.nota_id,
        referensi: order.nota_id,
        tanggal: nowIso()
      });
    }
    return poin;
  }

  function reversePoints(db, order) {
    if (!order || !order.poin_diberikan || order.poin_dibalikkan) return 0;
    const customer = db.pelanggan.find(function (c) { return c.id === order.pelanggan_id; });
    if (!customer) return 0;
    const poin = Number(order.poin_didapat || 0);
    const before = Number(customer.poin || 0);
    const potong = Math.min(before, poin);
    customer.poin = before - potong;
    customer.updated_at = nowIso();
    order.poin_dibalikkan = true;
    if (potong > 0) {
      db.poin_log.push({
        id: 'PL-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 99),
        pelanggan_id: customer.id,
        jenis: 'keluar',
        jumlah: potong,
        saldo_sebelum: before,
        saldo_sesudah: customer.poin,
        keterangan: 'Pembatalan poin ' + order.nota_id,
        referensi: order.nota_id,
        tanggal: nowIso()
      });
    }
    return potong;
  }

  function restoreStock(db, order) {
    if (!order || order.stock_restored) return 0;
    const details = db.pesanan_detail.filter(function (d) { return d.nota_id === order.nota_id; });
    details.forEach(function (d) {
      const p = db.produk.find(function (x) { return x.id === d.produk_id; });
      if (p) H.addLog(db, p, 'masuk', d.jumlah, 'Pengembalian stok ' + order.nota_id, order.nota_id);
    });
    order.stock_restored = true;
    H.bumpStock(db);
    return details.length;
  }

  function restoreVoucher(db, order) {
    if (!order || !order.voucher_kode) return;
    const v = db.voucher_pelanggan.find(function (x) { return x.kode === order.voucher_kode; });
    if (v && v.status === 'terpakai') {
      v.status = 'tersedia';
      v.nota_pakai = '';
      v.updated_at = nowIso();
    }
  }

  function resolveShipping(db, payload, customer, afterPromo) {
    const settings = H.settingsOf(db);
    const metode = String(payload.metode_kirim || '').toLowerCase() === 'ambil' ? 'ambil' : 'antar';
    if (metode === 'ambil') {
      return { metode: 'ambil', ongkir: 0, gratis: true, jarak_km: null, kurang_belanja: 0, gratis_potensi: false, sumber: 'ambil', zona: null };
    }
    const zona = H.findZone(db, payload, customer);
    let jarak = null;
    let sumber = '';
    if (payload.jarak_km !== undefined && payload.jarak_km !== null && payload.jarak_km !== '') {
      jarak = Number(payload.jarak_km);
      sumber = 'manual';
    } else if (payload.lat !== undefined && payload.lat !== null && payload.lat !== '' &&
        payload.lng !== undefined && payload.lng !== null && payload.lng !== '') {
      const dist = R.distanceInfo({ lat: payload.lat, lng: payload.lng, settings: settings });
      jarak = dist.jarak_km;
      sumber = 'koordinat';
    }
    if (jarak === null && zona) {
      jarak = Number(zona.jarak_km);
      sumber = 'zona';
    }
    if (jarak === null) {
      const err = new Error('Lokasi antar belum diketahui. Gunakan "Gunakan Lokasi Saya", masukkan jarak KM, atau pilih kelurahan.');
      err.code = 'LOKASI_KOSONG';
      throw err;
    }
    let quote = null;
    if (sumber === 'manual' || (settings && settings.tarif_dalam_radius === 0)) {
      const radius = (settings && settings.radius_gratis_km) || 2;
      const rate = (settings && settings.tarif_per_km) || 5000;
      const base = (settings && settings.tarif_dalam_radius != null) ? settings.tarif_dalam_radius : 0;
      const ongkir = jarak <= radius ? base : base + Math.ceil(jarak - radius) * rate;
      quote = {
        ongkir: ongkir,
        gratis: ongkir === 0,
        jarak_km: jarak,
        kurang_belanja: 0,
        gratis_potensi: jarak <= radius,
        alasan: jarak <= radius
          ? 'Gratis ongkir: jarak ' + jarak + ' km (≤ ' + radius + ' km).'
          : 'Ongkos kirim jarak ' + jarak + ' km (melebihi ' + radius + ' km: Rp ' + rate + '/km).'
      };
    } else {
      quote = R.quoteForDistance(jarak, afterPromo, settings, zona);
    }
    if (quote.di_luar_area) {
      const err = new Error('Maaf, jarak ' + jarak + ' km di luar area antar (' + settings.maks_jarak_antar_km + ' km). Silakan pilih "Ambil di Toko" agar tetap bisa belanja.');
      err.code = 'DI_LUAR_AREA';
      err.jarak_km = jarak;
      throw err;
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

  function validateLines(db, payload, customer, now) {
    const rawItems = payload.items || [];
    if (!rawItems.length) throw new Error('Keranjang belanja masih kosong.');
    if (rawItems.length > 60) throw new Error('Terlalu banyak jenis barang dalam satu pesanan.');
    const grouped = {};
    rawItems.forEach(function (it) {
      const id = String(it.produk_id || '');
      const qty = Math.max(1, parseInt(it.jumlah, 10) || 1);
      if (!id) return;
      grouped[id] = (grouped[id] || 0) + qty;
    });
    const ids = Object.keys(grouped);
    if (!ids.length) throw new Error('Keranjang belanja masih kosong.');
    let subtotal = 0;
    let diskonPromo = 0;
    let diskonReseller = 0;
    const lines = [];
    ids.forEach(function (id) {
      const p = db.produk.find(function (x) { return x.id === id; });
      if (!p || p.aktif === false) throw new Error('Salah satu produk tidak lagi tersedia.');
      const qty = grouped[id];
      if (qty > 999) throw new Error('Jumlah "' + p.nama_produk + '" melebihi batas 999.');
      if (Number(p.stok) < qty) {
        throw new Error('Stok "' + p.nama_produk + '" tidak cukup. Tersisa ' + p.stok + ' ' + (p.satuan || 'pcs') + '.');
      }
      const price = R.priceFor(p, db.promo, customer, now);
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

  function applyVoucher(db, payload, customer, afterPromo) {
    const kode = String(payload.voucher_kode || '').trim().toUpperCase();
    if (!kode) return { diskon: 0, voucher: null };
    const voucher = db.voucher_pelanggan.find(function (v) {
      return String(v.kode || '').toUpperCase() === kode;
    });
    if (!voucher) throw new Error('Kode voucher tidak ditemukan.');
    const katalog = db.voucher_katalog.find(function (v) { return String(v.id) === String(voucher.katalog_id); }) || {};
    const check = R.validateVoucher({
      voucher: voucher,
      katalog: katalog,
      subtotal_setelah_promo: afterPromo,
      customerId: customer.id,
      now: new Date()
    });
    if (!check.ok) throw new Error(check.alasan);
    return { diskon: check.diskon, voucher: voucher, katalog: katalog };
  }

  function applyKodePromo(db, payload, afterPromo, voucherDiskon) {
    const kode = String(payload.kode_promo || '').trim().toUpperCase();
    if (!kode) return { diskon: 0, kode: null };
    const check = R.validatePromoCode({
      kode: kode,
      daftar: db.kode_promo,
      subtotal_setelah_promo: afterPromo,
      now: new Date()
    });
    if (!check.ok) throw new Error(check.alasan);
    return { diskon: Math.max(0, Math.min(afterPromo - voucherDiskon, check.diskon)), kode: check.kode_promo };
  }

  function findWalkinCustomer(db, nama) {
    const target = String(nama || 'Pelanggan Umum').trim().toLowerCase();
    return (db.pelanggan || []).find(function (c) {
      const phone = String(c.telepon || '').replace(/\D/g, '');
      return !phone && String(c.nama_lengkap || '').trim().toLowerCase() === target;
    }) || null;
  }

  const BANK_CODES = ['BCA', 'MANDIRI', 'BRI'];
  const EWALLET_CODES = ['GOPAY', 'OVO', 'DANA', 'SHOPEEPAY'];

  function providerCode(choice, allowed, raw, prefixes) {
    const value = String(choice || '').trim().toUpperCase();
    if (allowed.indexOf(value) !== -1) return value;
    const source = String(raw || '').toLowerCase();
    for (let i = 0; i < prefixes.length; i++) {
      if (source.indexOf(prefixes[i]) === 0) {
        const candidate = source.slice(prefixes[i].length).toUpperCase();
        if (allowed.indexOf(candidate) !== -1) return candidate;
      }
    }
    return '';
  }

  function resolvePayment(rawMethod, bankChoice, walletChoice, isKasir) {
    let raw = String(rawMethod || '').trim().toLowerCase();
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

  DB.checkout = async function (payload) {
    const input = payload || {};
    await new Promise(function (r) { setTimeout(r, 220); });
    const db = H.loadDb();
    const settings = H.settingsOf(db);

    if (input.request_id) {
      const existing = db.pesanan.find(function (o) {
        return String(o.request_id) === String(input.request_id);
      });
      if (existing) return orderResult(db, existing);
    }

    const isKasir = input.sumber === 'kasir';
    const customerData = input.pelanggan || {};
    let nama = String(customerData.nama_lengkap || '').trim();
    const telepon = U.normalizePhone(customerData.telepon || '');
    const isWalkin = isKasir && !U.phoneOk(telepon);
    if (!nama) {
      if (isWalkin) nama = 'Pelanggan Umum';
      else throw new Error('Nama pelanggan wajib diisi.');
    }
    if (!isKasir && !U.phoneOk(telepon)) throw new Error('Nomor WhatsApp belum valid. Contoh: 081234567890.');
    const metodeKirim = String(input.metode_kirim || '').toLowerCase() === 'ambil' ? 'ambil' : 'antar';
    if (!isKasir && metodeKirim === 'antar' && !String(customerData.alamat || '').trim()) {
      throw new Error('Alamat pengiriman wajib diisi untuk pesanan antar.');
    }

    let customer = H.customerByPhone(db, telepon);
    if (isWalkin && !customer) customer = findWalkinCustomer(db, nama);
    let isNew = false;
    if (!customer) {
      isNew = !isWalkin;
      customer = {
        id: H.nextId(db, 'pelanggan', 'C', 3),
        nama_lengkap: nama,
        telepon: telepon,
        alamat: String(customerData.alamat || '').trim() || 'Ambil di toko',
        kecamatan: customerData.kecamatan || W.CONFIG.STORE.kecamatan,
        kelurahan: customerData.kelurahan || W.CONFIG.STORE.kelurahan,
        tipe: 'umum',
        poin: 0,
        total_belanja: 0,
        created_at: nowIso(),
        updated_at: nowIso()
      };
      db.pelanggan.push(customer);
    } else {
      customer.nama_lengkap = nama || customer.nama_lengkap;
      if (telepon) customer.telepon = telepon;
      if (String(customerData.alamat || '').trim()) customer.alamat = String(customerData.alamat).trim();
      if (customerData.kecamatan) customer.kecamatan = customerData.kecamatan;
      if (customerData.kelurahan) customer.kelurahan = customerData.kelurahan;
      customer.updated_at = nowIso();
    }

    const parsed = validateLines(db, input, customer, new Date());
    const afterPromo = Math.max(0, parsed.subtotal - parsed.diskonPromo);
    const ship = resolveShipping(db, input, customer, afterPromo);
    const voucher = applyVoucher(db, input, customer, afterPromo);
    const kodePromo = applyKodePromo(db, input, afterPromo, voucher.diskon);
    const totals = R.totals({
      lines: parsed.lines,
      voucher_diskon: voucher.diskon,
      kode_diskon: kodePromo.diskon,
      ongkir: ship.ongkir
    });

    const now = new Date();
    const timestamp = now.toISOString();
    const nota = 'WGK-' + U.localDateKey(now).slice(2).replace(/-/g, '') + '-' +
      String(Math.floor(1000 + Math.random() * 9000));
    const open = R.storeOpen(settings, now);
    const payment = resolvePayment(input.metode_bayar, input.bank_pilihan, input.ewallet_pilihan, isKasir);
    const metodeBayar = payment.metode;

    const status = isKasir ? 'Tiba di Lokasi' : 'Diterima';
    const isQris = !isKasir && (metodeBayar === 'qris');
    let qrPayload = '';
    if (isQris) {
      if (typeof U.buildDynamicQRIS === 'function') {
        qrPayload = U.buildDynamicQRIS({
          amount: totals.total_bayar,
          nota_id: nota,
          merchantName: input.store_nama || 'WARUNG BHAKTI KARYA'
        });
      } else {
        qrPayload = '00020101021226500014ID.CO.QRIS.WWW0118936009990000000001520454115303360540' +
          String(totals.total_bayar).length + totals.total_bayar + '5802ID5919WARUNG BHAKTI KARYA6005DEPOK6105164576304ABCD';
      }
    }

    const payStatus = paymentStatusLabel(payment, isKasir);

    const order = {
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
      ongkir: totals.ongkir,
      ongkir_gratis: !!ship.gratis,
      jarak_km: ship.jarak_km,
      zona_id: ship.zona ? ship.zona.id : '',
      kurang_belanja: ship.kurang_belanja || 0,
      gratis_potensi: !!ship.gratis_potensi,
      subtotal: totals.subtotal,
      diskon_promo: totals.diskon_promo,
      diskon_reseller: parsed.diskonReseller,
      subtotal_setelah_promo: totals.subtotal_setelah_promo,
      voucher_kode: voucher.voucher ? voucher.voucher.kode : '',
      voucher_diskon: totals.voucher_diskon,
      kode_promo: kodePromo.kode ? kodePromo.kode.kode : '',
      diskon_kode: totals.kode_diskon,
      total_bayar: totals.total_bayar,
      poin_didapat: 0,
      poin_diberikan: false,
      poin_dibalikkan: false,
      stock_restored: false,
      toko_tutup: !open.buka,
      toko_pesan: open.buka ? '' : open.pesan,
      catatan: String(input.catatan || '').slice(0, 500),
      pembayaran_status: payStatus,
      qr_payload: qrPayload,
      diterima_at: timestamp,
      dikemas_at: isKasir ? timestamp : '',
      dikirim_at: isKasir ? timestamp : '',
      tiba_at: isKasir ? timestamp : '',
      is_new_customer: isNew,
      items: parsed.lines,
      created_at: timestamp,
      updated_at: timestamp
    };
    db.pesanan.push(order);

    parsed.lines.forEach(function (line) {
      db.pesanan_detail.push({
        id: 'DTL-' + nota + '-' + db.pesanan_detail.length,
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
      const p = db.produk.find(function (x) { return x.id === line.produk_id; });
      H.addLog(db, p, 'keluar', line.jumlah, 'Penjualan ' + (isKasir ? 'kasir ' : 'online ') + nota, nota, timestamp);
      p.penjualan = Number(p.penjualan || 0) + line.jumlah;
    });

    if (voucher.voucher) {
      voucher.voucher.status = 'terpakai';
      voucher.voucher.nota_pakai = nota;
      voucher.voucher.updated_at = timestamp;
    }
    if (kodePromo.kode) {
      kodePromo.kode.terpakai = Number(kodePromo.kode.terpakai || 0) + 1;
      kodePromo.kode.updated_at = timestamp;
    }

    customer.total_belanja = Number(customer.total_belanja || 0) + totals.total_bayar;
    customer.updated_at = timestamp;
    if (isKasir && U.phoneOk(telepon)) awardPoints(db, order);

    db.transaksi.push({
      id: 'TRX-' + now.getTime().toString(36).toUpperCase(),
      nota_id: nota,
      tanggal: timestamp,
      total_bayar: totals.total_bayar,
      status: status,
      metode_bayar: metodeBayar,
      metode_asal: payment.asal,
      metode_kirim: ship.metode,
      ongkir: totals.ongkir
    });

    H.bumpStock(db, timestamp);
    H.rebuildTodayDaily(db);
    H.saveDb(db);
    const result = orderResult(db, order);
    result.kurang_belanja = ship.kurang_belanja || 0;
    result.gratis_potensi = !!ship.gratis_potensi;
    result.alasan_ongkir = ship.alasan || '';
    result.sumber_jarak = ship.sumber;
    return result;
  };

  DB._order = {
    orderResult: orderResult,
    awardPoints: awardPoints,
    reversePoints: reversePoints,
    restoreStock: restoreStock,
    restoreVoucher: restoreVoucher
  };
})(window.WGK = window.WGK || {});
