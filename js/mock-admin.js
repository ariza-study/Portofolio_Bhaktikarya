/* ==========================================================================
   Mock Database — Aksi pemilik (katalog, stok, promo, voucher, pengaturan)
   ========================================================================== */
(function (W) {
  'use strict';

  const U = W.U;
  const R = W.Rules;
  const DB = W.MockDB;
  const H = DB._h;
  const clone = H.clone;
  const nowIso = H.nowIso;

  function dashboard(db) {
    const now = new Date();
    const todayKey = U.localDateKey(now);
    const settings = H.settingsOf(db);
    const live = db.pesanan.filter(function (o) { return !R.isCancelStatus(o.status); });
    let omsetHariIni = 0;
    let pesananHariIni = 0;
    let omset7 = 0;
    let totalOmset = 0;
    let piutang = 0;
    const keys7 = [];
    for (let i = 6; i >= 0; i--) keys7.push(U.localDateKey(U.addDays(now, -i)));

    const dailyMap = {};
    for (let i = 29; i >= 0; i--) {
      const key = U.localDateKey(U.addDays(now, -i));
      dailyMap[key] = { tanggal: key, label: U.formatDate(new Date(key + 'T12:00:00'), { day: 'numeric', month: 'short' }), omset: 0, pesanan: 0 };
    }

    live.forEach(function (o) {
      const key = U.localDateKey(o.tanggal);
      const total = Number(o.total_bayar || 0);
      totalOmset += total;
      if (key === todayKey) { omsetHariIni += total; pesananHariIni++; }
      if (keys7.indexOf(key) !== -1) omset7 += total;
      if (dailyMap[key]) {
        dailyMap[key].omset += total;
        dailyMap[key].pesanan += 1;
      }
    });

    db.bon.forEach(function (b) {
      if (b.status !== 'lunas') piutang += Number(b.sisa || 0);
    });

    const catMap = {};
    db.kategori.forEach(function (k) { catMap[k.id] = k.nama_kategori; });
    const products = db.produk.map(function (p) {
      return Object.assign({}, p, { kategori_nama: catMap[p.kategori_id] || 'Lainnya' });
    });

    const todayDetails = db.pesanan_detail.filter(function (d) {
      const order = db.pesanan.find(function (o) { return o.nota_id === d.nota_id; });
      return order && R.dateKey(order.tanggal) === todayKey && !R.isCancelStatus(order.status);
    });
    const qtyByProduct = {};
    todayDetails.forEach(function (d) {
      qtyByProduct[d.produk_id] = (qtyByProduct[d.produk_id] || 0) + Number(d.jumlah || 0);
    });
    const topSellers = products.map(function (p) {
      return Object.assign({}, p, {
        qty_hari_ini: qtyByProduct[p.id] || 0,
        omzet: Number(p.penjualan || 0) * Number(p.harga || 0)
      });
    }).sort(function (a, b) {
      if (b.qty_hari_ini !== a.qty_hari_ini) return b.qty_hari_ini - a.qty_hari_ini;
      return Number(b.penjualan || 0) - Number(a.penjualan || 0);
    }).slice(0, 5);

    const statusCounts = {};
    db.pesanan.forEach(function (o) { statusCounts[o.status] = (statusCounts[o.status] || 0) + 1; });

    const weekly = [];
    for (let i = 5; i >= 0; i--) {
      const end = U.addDays(now, -i * 7);
      const start = U.addDays(end, -6);
      let total = 0;
      let count = 0;
      live.forEach(function (o) {
        const d = new Date(o.tanggal);
        if (d >= new Date(U.localDateKey(start) + 'T00:00:00') && d <= new Date(U.localDateKey(end) + 'T23:59:59')) {
          total += Number(o.total_bayar || 0);
          count++;
        }
      });
      weekly.push({
        label: U.formatDate(start, { day: 'numeric', month: 'short' }) + '–' + U.formatDate(end, { day: 'numeric', month: 'short' }),
        omset: total,
        pesanan: count
      });
    }

    const lowStock = products.filter(function (p) {
      return p.aktif !== false && Number(p.stok) <= settings.low_stock;
    }).sort(function (a, b) { return Number(a.stok) - Number(b.stok); });

    return {
      omset_hari_ini: omsetHariIni,
      pesanan_hari_ini: pesananHariIni,
      omset_7_hari: omset7,
      total_omset: totalOmset,
      total_pesanan: db.pesanan.length,
      pesanan_aktif: db.pesanan.filter(function (o) {
        return !R.isCancelStatus(o.status) && o.status !== 'Tiba di Lokasi';
      }).length,
      perlu_diproses: db.pesanan.filter(function (o) {
        return o.status === 'Diterima' || o.status === 'Dikemas';
      }).length,
      stok_kritis: lowStock.length,
      stok_menipis: lowStock.filter(function (p) { return Number(p.stok) > 0; }).length,
      stok_habis: products.filter(function (p) { return Number(p.stok) <= 0; }).length,
      total_produk: products.length,
      total_pelanggan: db.pelanggan.length,
      rata_rata_order: live.length ? totalOmset / live.length : 0,
      piutang: piutang,
      status_counts: statusCounts,
      daily: Object.keys(dailyMap).map(function (k) { return dailyMap[k]; }),
      weekly: weekly,
      top_sellers: topSellers,
      low_stock: lowStock.slice(0, 10),
      poin_hari_ini: db.poin_log.filter(function (l) {
        return l.jenis === 'masuk' && R.dateKey(l.tanggal) === todayKey;
      }).reduce(function (s, l) { return s + Number(l.jumlah || 0); }, 0)
    };
  }

  DB.adminData = async function () {
    await new Promise(function (r) { setTimeout(r, 150); });
    const db = H.loadDb();
    const orders = db.pesanan.slice()
      .sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); })
      .map(function (o) { return H.enrichOrder(db, o); });
    const catMap = {};
    db.kategori.forEach(function (k) { catMap[k.id] = k.nama_kategori; });
    const products = db.produk.map(function (p) {
      return Object.assign({}, p, { kategori_nama: catMap[p.kategori_id] || 'Lainnya' });
    });
    const settings = H.settingsOf(db);
    const catalogMap = {};
    db.voucher_katalog.forEach(function (v) { catalogMap[v.id] = v; });
    const vouchers = db.voucher_pelanggan.map(function (v) {
      const cust = db.pelanggan.find(function (c) { return c.id === v.pelanggan_id; }) || {};
      const cat = catalogMap[v.katalog_id] || {};
      return Object.assign({}, v, {
        nama_pelanggan: cust.nama_lengkap || 'Pelanggan',
        telepon: cust.telepon || '',
        nama: cat.nama || 'Voucher',
        nilai: Number(cat.nilai || 0)
      });
    }).sort(function (a, b) { return new Date(b.tgl_tukar) - new Date(a.tgl_tukar); });

    return {
      produk: products,
      kategori: clone(db.kategori),
      pelanggan: clone(db.pelanggan).sort(function (a, b) { return Number(b.total_belanja) - Number(a.total_belanja); }),
      pesanan: orders,
      stok_log: clone(db.stok_log).sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); }).slice(0, 150),
      transaksi: clone(db.transaksi).sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); }).slice(0, 150),
      promo: clone(db.promo),
      zona_ongkir: clone(db.zona_ongkir),
      voucher_katalog: clone(db.voucher_katalog),
      voucher_pelanggan: vouchers,
      poin_log: clone(db.poin_log).sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); }).slice(0, 100),
      stok_harian: clone(db.stok_harian),
      pengaturan: clone(settings),
      bon: clone(db.bon),
      bon_bayar: clone(db.bon_bayar),
      stok_alert: clone(db.stok_alert),
      rutinitas: clone(db.rutinitas),
      kode_promo: clone(db.kode_promo),
      backup_log: clone(db.backup_log || []),
      dashboard: dashboard(db),
      meta: {
        mode: 'demo',
        server_time: nowIso(),
        low_stock_threshold: settings.low_stock,
        versi_stok: db.meta.versi_stok,
        stok_diperbarui: db.meta.stok_diperbarui,
        backup_terakhir: db.meta.backup_terakhir || '',
        toko_buka: settings.toko_buka
      }
    };
  };

  DB.saveProduct = async function (product) {
    await new Promise(function (r) { setTimeout(r, 150); });
    const db = H.loadDb();
    const p = product || {};
    const nama = String(p.nama_produk || '').trim();
    if (!nama) throw new Error('Nama produk wajib diisi.');
    if (!p.kategori_id) throw new Error('Kategori produk wajib dipilih.');
    const harga = Number(p.harga);
    const hargaBeli = Number(p.harga_beli);
    const hargaReseller = Number(p.harga_reseller || 0);
    const stok = Number(p.stok);
    if (!(harga > 0)) throw new Error('Harga jual harus lebih dari 0.');
    if (hargaBeli < 0 || stok < 0) throw new Error('Harga beli dan stok tidak boleh negatif.');
    if (hargaBeli > harga) throw new Error('Harga beli tidak boleh melebihi harga jual.');
    if (hargaReseller < 0) throw new Error('Harga reseller tidak boleh negatif.');
    const timestamp = nowIso();
    let existing = db.produk.find(function (x) { return x.id === p.id; });
    if (existing) {
      const stokBefore = Number(existing.stok || 0);
      Object.assign(existing, {
        nama_produk: nama,
        kategori_id: p.kategori_id,
        harga: harga,
        harga_beli: hargaBeli,
        harga_reseller: hargaReseller,
        badge_status: String(p.badge_status || ''),
        alias: String(p.alias || ''),
        deskripsi: String(p.deskripsi || ''),
        gambar: String(p.gambar || ''),
        satuan: String(p.satuan || 'pcs'),
        min_order: Number(p.min_order || 1),
        aktif: p.aktif !== false,
        updated_at: timestamp
      });
      if (stok !== stokBefore) {
        H.addLog(db, existing, stok > stokBefore ? 'masuk' : 'keluar', Math.abs(stok - stokBefore),
          'Penyesuaian stok dari katalog', 'KATALOG', timestamp);
      }
      H.bumpStock(db, timestamp);
      H.rebuildTodayDaily(db);
      H.saveDb(db);
      return clone(existing);
    }
    const created = {
      id: H.nextId(db, 'produk', 'P', 3),
      nama_produk: nama,
      kategori_id: p.kategori_id,
      harga: harga,
      harga_beli: hargaBeli,
      harga_reseller: hargaReseller,
      stok: 0,
      penjualan: 0,
      badge_status: String(p.badge_status || ''),
      alias: String(p.alias || ''),
      deskripsi: String(p.deskripsi || ''),
      gambar: String(p.gambar || ''),
      satuan: String(p.satuan || 'pcs'),
      min_order: Number(p.min_order || 1),
      aktif: p.aktif !== false,
      created_at: timestamp,
      updated_at: timestamp
    };
    db.produk.push(created);
    if (stok > 0) H.addLog(db, created, 'masuk', stok, 'Stok awal produk baru', created.id, timestamp);
    H.bumpStock(db, timestamp);
    H.rebuildTodayDaily(db);
    H.saveDb(db);
    return clone(created);
  };

  DB.deleteProduct = async function (id) {
    await new Promise(function (r) { setTimeout(r, 120); });
    const db = H.loadDb();
    const product = db.produk.find(function (p) { return p.id === id; });
    if (!product) throw new Error('Produk tidak ditemukan.');
    db.produk = db.produk.filter(function (p) { return p.id !== id; });
    H.bumpStock(db);
    H.saveDb(db);
    return { id: id };
  };

  DB.stockMutation = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 130); });
    const db = H.loadDb();
    const p = db.produk.find(function (x) { return x.id === payload.produk_id; });
    if (!p) throw new Error('Produk tidak ditemukan.');
    const jenis = payload.jenis === 'masuk' ? 'masuk' : 'keluar';
    const jumlah = parseInt(payload.jumlah, 10);
    if (!jumlah || jumlah <= 0) throw new Error('Jumlah mutasi harus lebih dari 0.');
    if (jenis === 'keluar' && jumlah > Number(p.stok || 0)) {
      throw new Error('Stok tidak cukup. Stok saat ini ' + p.stok + ' ' + (p.satuan || 'pcs') + '.');
    }
    const log = H.addLog(db, p, jenis, jumlah,
      String(payload.keterangan || (jenis === 'masuk' ? 'Barang masuk' : 'Barang keluar')), 'MANUAL');
    if (jenis === 'masuk' && Number(p.stok) > 0) {
      db.stok_alert.forEach(function (a) {
        if (a.produk_id === p.id && a.status === 'menunggu') {
          a.status = 'tersedia';
          a.updated_at = nowIso();
        }
      });
    }
    H.bumpStock(db, log.tanggal);
    H.rebuildTodayDaily(db);
    H.saveDb(db);
    return { produk: clone(p), log: clone(log) };
  };

  DB.savePromo = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 140); });
    const db = H.loadDb();
    const list = Array.isArray(payload && payload.promos) ? payload.promos : [payload];
    const saved = [];
    list.forEach(function (item) {
      const produkId = String(item.produk_id || '');
      if (!db.produk.some(function (p) { return p.id === produkId; })) {
        throw new Error('Pilih produk yang akan didiskon.');
      }
      const tipe = String(item.tipe || 'persen').toLowerCase() === 'nominal' ? 'nominal' : 'persen';
      const nilai = Number(item.nilai);
      if (!(nilai > 0)) throw new Error('Nilai diskon harus lebih dari 0.');
      if (tipe === 'persen' && nilai > 100) throw new Error('Diskon persen maksimal 100%.');
      if (item.mulai && item.selesai && new Date(item.mulai).getTime() > new Date(item.selesai).getTime()) {
        throw new Error('Tanggal mulai tidak boleh setelah tanggal selesai.');
      }
      let promo = item.id ? db.promo.find(function (x) { return x.id === item.id; }) : null;
      const timestamp = nowIso();
      if (promo) {
        Object.assign(promo, {
          produk_id: produkId,
          tipe: tipe,
          nilai: nilai,
          mulai: String(item.mulai || ''),
          selesai: String(item.selesai || ''),
          aktif: item.aktif !== false,
          updated_at: timestamp
        });
      } else {
        promo = {
          id: H.nextId(db, 'promo', 'PR', 2),
          produk_id: produkId,
          tipe: tipe,
          nilai: nilai,
          mulai: String(item.mulai || ''),
          selesai: String(item.selesai || ''),
          aktif: item.aktif !== false,
          created_at: timestamp,
          updated_at: timestamp
        };
        db.promo.push(promo);
      }
      saved.push(clone(promo));
    });
    H.saveDb(db);
    return { promo: saved };
  };

  DB.stopPromo = async function (id) {
    await new Promise(function (r) { setTimeout(r, 100); });
    const db = H.loadDb();
    const promo = db.promo.find(function (x) { return x.id === id; });
    if (!promo) throw new Error('Promo tidak ditemukan.');
    promo.aktif = false;
    promo.updated_at = nowIso();
    H.saveDb(db);
    return clone(promo);
  };

  DB.deletePromo = async function (id) {
    await new Promise(function (r) { setTimeout(r, 100); });
    const db = H.loadDb();
    db.promo = db.promo.filter(function (x) { return x.id !== id; });
    H.saveDb(db);
    return { id: id };
  };

  DB.saveVoucherKatalog = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 130); });
    const db = H.loadDb();
    const katalog = payload || {};
    const nama = String(katalog.nama || '').trim();
    if (!nama) throw new Error('Nama voucher wajib diisi.');
    const poin = Number(katalog.poin_dibutuhkan);
    const nilai = Number(katalog.nilai);
    if (!(poin > 0)) throw new Error('Poin yang dibutuhkan harus lebih dari 0.');
    if (!(nilai > 0)) throw new Error('Nilai voucher harus lebih dari 0.');
    const tipe = String(katalog.tipe || 'nominal').toLowerCase() === 'persen' ? 'persen' : 'nominal';
    if (tipe === 'persen' && nilai > 100) throw new Error('Nilai persen maksimal 100%.');
    const timestamp = nowIso();
    let voucher = katalog.id ? db.voucher_katalog.find(function (x) { return x.id === katalog.id; }) : null;
    if (voucher) {
      Object.assign(voucher, {
        nama: nama,
        poin_dibutuhkan: poin,
        tipe: tipe,
        nilai: nilai,
        min_belanja: Number(katalog.min_belanja || 0),
        masa_berlaku_hari: Number(katalog.masa_berlaku_hari || 30),
        aktif: katalog.aktif !== false,
        updated_at: timestamp
      });
    } else {
      voucher = {
        id: H.nextId(db, 'voucher_katalog', 'V', 2),
        nama: nama,
        poin_dibutuhkan: poin,
        tipe: tipe,
        nilai: nilai,
        min_belanja: Number(katalog.min_belanja || 0),
        masa_berlaku_hari: Number(katalog.masa_berlaku_hari || 30),
        aktif: katalog.aktif !== false,
        created_at: timestamp,
        updated_at: timestamp
      };
      db.voucher_katalog.push(voucher);
    }
    H.saveDb(db);
    return clone(voucher);
  };

  DB.saveSettings = async function (settings) {
    await new Promise(function (r) { setTimeout(r, 130); });
    const db = H.loadDb();
    const patch = {};
    Object.keys(R.DEFAULTS).forEach(function (key) {
      if (settings && settings[key] !== undefined && settings[key] !== null && settings[key] !== '') {
        patch[key] = settings[key];
      }
    });
    if (patch.toko_buka !== undefined) {
      patch.toko_buka = patch.toko_buka === true || patch.toko_buka === 'true' ||
        patch.toko_buka === 'TRUE' || patch.toko_buka === 1 || patch.toko_buka === '1';
    }
    H.setSettings(db, patch);
    const merged = H.settingsOf(db);
    H.saveDb(db);
    return clone(merged);
  };

  DB.saveZona = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 120); });
    const db = H.loadDb();
    const list = Array.isArray(payload && payload.zona) ? payload.zona : [payload];
    const saved = [];
    list.forEach(function (item) {
      const kelurahan = String(item.kelurahan || '').trim();
      if (!kelurahan) throw new Error('Nama kelurahan wajib diisi.');
      const jarak = Number(item.jarak_km);
      const tarif = Number(item.tarif || 0);
      if (!(jarak > 0)) throw new Error('Jarak zona harus lebih dari 0 km.');
      if (tarif < 0) throw new Error('Tarif tidak boleh negatif.');
      let zone = item.id ? db.zona_ongkir.find(function (z) { return z.id === item.id; }) : null;
      if (zone) {
        Object.assign(zone, {
          kelurahan: kelurahan,
          kecamatan: String(item.kecamatan || ''),
          jarak_km: jarak,
          tarif: tarif,
          aktif: item.aktif !== false
        });
      } else {
        zone = {
          id: H.nextId(db, 'zona_ongkir', 'Z', 2),
          kelurahan: kelurahan,
          kecamatan: String(item.kecamatan || ''),
          jarak_km: jarak,
          tarif: tarif,
          aktif: item.aktif !== false
        };
        db.zona_ongkir.push(zone);
      }
      saved.push(clone(zone));
    });
    H.saveDb(db);
    return { zona: saved };
  };

  DB.saveKodePromo = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 120); });
    const db = H.loadDb();
    const item = payload || {};
    const kode = String(item.kode || '').trim().toUpperCase();
    if (!kode) throw new Error('Kode promo wajib diisi.');
    if (db.kode_promo.some(function (k) { return k.kode === kode && k.id !== item.id; })) {
      throw new Error('Kode promo sudah dipakai.');
    }
    const nilai = Number(item.nilai);
    if (!(nilai > 0)) throw new Error('Nilai kode promo harus lebih dari 0.');
    const timestamp = nowIso();
    let promo = item.id ? db.kode_promo.find(function (k) { return k.id === item.id; }) : null;
    if (promo) {
      Object.assign(promo, {
        kode: kode,
        tipe: String(item.tipe || 'persen').toLowerCase() === 'nominal' ? 'nominal' : 'persen',
        nilai: nilai,
        min_belanja: Number(item.min_belanja || 0),
        mulai: String(item.mulai || ''),
        selesai: String(item.selesai || ''),
        kuota: Number(item.kuota || 0),
        aktif: item.aktif !== false,
        updated_at: timestamp
      });
    } else {
      promo = {
        id: H.nextId(db, 'kode_promo', 'KP', 2),
        kode: kode,
        tipe: String(item.tipe || 'persen').toLowerCase() === 'nominal' ? 'nominal' : 'persen',
        nilai: nilai,
        min_belanja: Number(item.min_belanja || 0),
        mulai: String(item.mulai || ''),
        selesai: String(item.selesai || ''),
        kuota: Number(item.kuota || 0),
        terpakai: 0,
        aktif: item.aktif !== false,
        created_at: timestamp,
        updated_at: timestamp
      };
      db.kode_promo.push(promo);
    }
    H.saveDb(db);
    return clone(promo);
  };

  DB.stopKodePromo = async function (id) {
    await new Promise(function (r) { setTimeout(r, 90); });
    const db = H.loadDb();
    const promo = db.kode_promo.find(function (k) { return k.id === id; });
    if (!promo) throw new Error('Kode promo tidak ditemukan.');
    promo.aktif = false;
    promo.updated_at = nowIso();
    H.saveDb(db);
    return clone(promo);
  };

  DB._dashboard = dashboard;
})(window.WGK = window.WGK || {});
