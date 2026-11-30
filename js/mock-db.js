/* ==========================================================================
   Mock Database — Mode Demo (bagian inti)
   Meniru kontrak API Google Apps Script dan menyimpan data di localStorage.
   Seluruh perhitungan uang dihitung ulang di sini, bukan dari angka klien.
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const delay = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 120); }); };
  const clone = function (obj) { return JSON.parse(JSON.stringify(obj)); };
  const nowIso = function () { return new Date().toISOString(); };

  function loadDb() {
    let db = U.storage.get(CFG.DEMO_DB_KEY, null);
    if (!db || !db.produk || !db.produk.length) {
      db = W.MockSeed.buildSeed();
      U.storage.set(CFG.DEMO_DB_KEY, db);
    }
    ['promo', 'zona_ongkir', 'voucher_katalog', 'voucher_pelanggan', 'poin_log', 'stok_harian',
      'pengaturan', 'bon', 'bon_bayar', 'stok_alert', 'rutinitas', 'kode_promo', 'backup_log'
    ].forEach(function (key) {
      if (!Array.isArray(db[key])) db[key] = [];
    });
    db.meta = db.meta || {};
    if (!db.meta.versi_stok) db.meta.versi_stok = 1;
    if (!db.meta.stok_diperbarui) db.meta.stok_diperbarui = nowIso();
    return db;
  }

  function saveDb(db) {
    U.storage.set(CFG.DEMO_DB_KEY, db);
    return db;
  }

  function settingsOf(db) {
    const raw = {};
    (db.pengaturan || []).forEach(function (row) {
      const key = row.key !== undefined ? row.key : row.nilai_key;
      if (key !== undefined) raw[key] = row.nilai !== undefined ? row.nilai : row.value;
    });
    return R.mergeSettings(Object.assign({}, CFG.SETTINGS, raw));
  }

  function setSettings(db, patch) {
    Object.keys(patch || {}).forEach(function (key) {
      const value = patch[key];
      const row = db.pengaturan.find(function (r) { return r.key === key; });
      if (row) {
        row.nilai = value;
        row.updated_at = nowIso();
      } else {
        db.pengaturan.push({ key: key, nilai: value, updated_at: nowIso() });
      }
    });
  }

  function nextId(db, table, prefix, pad) {
    const max = (db[table] || []).reduce(function (m, row) {
      const n = parseInt(String(row.id || '').replace(/\D/g, ''), 10) || 0;
      return Math.max(m, n);
    }, 0);
    return prefix + String(max + 1).padStart(pad || 3, '0');
  }

  function bumpStock(db, at) {
    db.meta.versi_stok = Number(db.meta.versi_stok || 0) + 1;
    db.meta.stok_diperbarui = at || nowIso();
  }

  function rebuildTodayDaily(db) {
    const day = U.localDateKey(new Date());
    db.produk.forEach(function (p) {
      let row = db.stok_harian.find(function (x) { return x.produk_id === p.id && x.tanggal === day; });
      const summary = R.stockDaySummary(db.stok_log, p.id, p.stok, day);
      if (!row) {
        row = {
          id: 'SH-' + day + '-' + p.id,
          tanggal: day,
          produk_id: p.id,
          stok_awal_hari: summary.stok_awal_hari,
          masuk_hari: summary.masuk_hari,
          keluar_hari: summary.keluar_hari,
          sisa: summary.sisa,
          updated_at: nowIso()
        };
        db.stok_harian.push(row);
      } else {
        row.masuk_hari = summary.masuk_hari;
        row.keluar_hari = summary.keluar_hari;
        row.sisa = summary.sisa;
        row.stok_awal_hari = summary.stok_awal_hari;
        row.updated_at = nowIso();
      }
    });
  }

  function addLog(db, produk, jenis, jumlah, keterangan, referensi, at) {
    const before = Number(produk.stok || 0);
    const qty = Math.max(0, parseInt(jumlah, 10) || 0);
    const after = jenis === 'masuk' ? before + qty : Math.max(0, before - qty);
    produk.stok = after;
    produk.updated_at = at || nowIso();
    const log = {
      id: 'LOG-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 999),
      produk_id: produk.id,
      nama_produk: produk.nama_produk,
      jenis: jenis,
      jumlah: qty,
      keterangan: String(keterangan || ''),
      tanggal: at || nowIso(),
      stok_sebelum: before,
      stok_sesudah: after,
      referensi: String(referensi || '')
    };
    db.stok_log.unshift(log);
    return log;
  }

  function customerByPhone(db, phone) {
    const normalized = U.normalizePhone(phone);
    if (normalized.replace(/\D/g, '').length < 6) return null;
    return db.pelanggan.find(function (c) { return U.normalizePhone(c.telepon) === normalized; }) || null;
  }

  function findZone(db, payload, customer) {
    const list = (db.zona_ongkir || []).filter(function (z) { return z.aktif !== false; });
    const id = payload.zona_id;
    if (id) {
      const zone = list.find(function (z) { return String(z.id) === String(id); });
      if (zone) return zone;
    }
    const kel = String(payload.kelurahan || (customer && customer.kelurahan) || '').trim().toLowerCase();
    const kec = String(payload.kecamatan || (customer && customer.kecamatan) || '').trim().toLowerCase();
    return list.find(function (z) {
      if (kel && String(z.kelurahan).toLowerCase() === kel) {
        return !kec || !z.kecamatan || String(z.kecamatan).toLowerCase() === kec;
      }
      return false;
    }) || null;
  }

  function enrichProduct(db, p, customer, now) {
    const cat = db.kategori.find(function (k) { return k.id === p.kategori_id; }) || {};
    const price = R.priceFor(p, db.promo, customer, now);
    const stock = R.stockStatus(p.stok, settingsOf(db).low_stock);
    return Object.assign({}, p, price, {
      kategori_nama: cat.nama_kategori || 'Lainnya',
      stok_status: stock.label,
      stok_key: stock.key,
      stok_class: stock.className,
      stok_hint: R.stockHint(p.stok),
      promo_badge: price.promo ? price.promo.badge : '',
      diskon_persen: price.harga_normal ? Math.round(price.total_diskon / price.harga_normal * 100) : 0
    });
  }

  function enrichOrder(db, order) {
    if (!order) return null;
    const customer = db.pelanggan.find(function (c) { return c.id === order.pelanggan_id; }) || {};
    const detailRows = order.items || db.pesanan_detail.filter(function (d) { return d.nota_id === order.nota_id; });
    const items = detailRows.map(function (it) {
      return Object.assign({}, it, {
        subtotal: Number(it.subtotal || (it.harga_satuan * it.jumlah)),
        gambar: it.gambar || (db.produk.find(function (p) { return p.id === it.produk_id; }) || {}).gambar || ''
      });
    });
    const enriched = Object.assign({}, order, {
      nama_lengkap: customer.nama_lengkap || 'Pelanggan',
      telepon: customer.telepon || '',
      alamat: customer.alamat || '',
      kecamatan: customer.kecamatan || 'Tapos',
      kelurahan: customer.kelurahan || 'Cilangkap',
      tipe_pelanggan: customer.tipe || 'umum',
      items: items,
      item_count: items.reduce(function (s, it) { return s + Number(it.jumlah || 0); }, 0)
    });
    enriched.timeline = U.buildTimeline(enriched);
    return enriched;
  }

  function ownedVouchers(db, customerId) {
    const catalogMap = {};
    db.voucher_katalog.forEach(function (v) { catalogMap[v.id] = v; });
    return db.voucher_pelanggan.filter(function (v) {
      return String(v.pelanggan_id) === String(customerId);
    }).map(function (v) {
      const cat = catalogMap[v.katalog_id] || {};
      const expired = v.tgl_kedaluwarsa && !R.isActiveWindow('', v.tgl_kedaluwarsa, new Date());
      return Object.assign({}, v, {
        nama: cat.nama || 'Voucher',
        nilai: Number(cat.nilai || 0),
        tipe: cat.tipe || 'nominal',
        min_belanja: Number(cat.min_belanja || 0),
        masa_berlaku_hari: Number(cat.masa_berlaku_hari || 0),
        status_efektif: expired && String(v.status).toLowerCase() === 'tersedia' ? 'kedaluwarsa' : v.status,
        berakhir: v.tgl_kedaluwarsa ? R.daysLeftLabel(v.tgl_kedaluwarsa) : ''
      });
    }).sort(function (a, b) {
      if (a.status_efektif === b.status_efektif) return new Date(b.tgl_tukar) - new Date(a.tgl_tukar);
      return a.status_efektif === 'tersedia' ? -1 : 1;
    });
  }

  function stokLivePayload(db, since) {
    const settings = settingsOf(db);
    const today = U.localDateKey(new Date());
    const sinceTime = since ? new Date(since).getTime() : 0;
    const rows = db.produk.map(function (p) {
      let row = db.stok_harian.find(function (x) { return x.produk_id === p.id && x.tanggal === today; });
      const summary = R.stockDaySummary(db.stok_log, p.id, p.stok, today);
      if (!row) row = summary;
      const status = R.stockStatus(p.stok, settings.low_stock);
      return {
        id: p.id,
        nama: p.nama_produk,
        nama_produk: p.nama_produk,
        satuan: p.satuan,
        stok_awal_hari: Number(row.stok_awal_hari || 0),
        masuk_hari: Number(row.masuk_hari || 0),
        keluar_hari: Number(row.keluar_hari || 0),
        sisa: Number(p.stok || 0),
        status: status.label,
        stok_key: status.key,
        updated_at: p.updated_at || ''
      };
    });
    const aktivitas = db.stok_log.slice().sort(function (a, b) {
      return new Date(b.tanggal) - new Date(a.tanggal);
    }).filter(function (log) {
      return !sinceTime || new Date(log.tanggal).getTime() > sinceTime;
    }).slice(0, 25).map(function (log) {
      return {
        id: log.id,
        produk_id: log.produk_id,
        nama_produk: log.nama_produk,
        jenis: log.jenis,
        jumlah: Number(log.jumlah || 0),
        sisa: Number(log.stok_sesudah || 0),
        keterangan: log.keterangan,
        referensi: log.referensi,
        tanggal: log.tanggal
      };
    });
    const berubah = rows.filter(function (r) {
      return !sinceTime || new Date(r.updated_at).getTime() > sinceTime;
    }).map(function (r) { return r.id; });
    return {
      versi: Number(db.meta.versi_stok || 1),
      diperbarui_pada: db.meta.stok_diperbarui || nowIso(),
      tanggal: today,
      produk: rows,
      berubah: berubah,
      aktivitas: aktivitas,
      jumlah_produk: rows.length,
      low_stock: settings.low_stock,
      toko_buka: settings.toko_buka
    };
  }

  const helpers = {
    loadDb: loadDb,
    saveDb: saveDb,
    settingsOf: settingsOf,
    setSettings: setSettings,
    nextId: nextId,
    bumpStock: bumpStock,
    rebuildTodayDaily: rebuildTodayDaily,
    addLog: addLog,
    customerByPhone: customerByPhone,
    findZone: findZone,
    enrichProduct: enrichProduct,
    enrichOrder: enrichOrder,
    ownedVouchers: ownedVouchers,
    stokLivePayload: stokLivePayload,
    clone: clone,
    nowIso: nowIso
  };

  const MockDB = {
    _h: helpers,
    _get: loadDb,

    reset: function () {
      U.storage.remove(CFG.DEMO_DB_KEY);
      U.storage.remove(W.MockSeed.BACKUP_KEY);
      return loadDb();
    },

    bootstrap: async function () {
      await delay(100);
      const db = loadDb();
      const settings = settingsOf(db);
      const now = new Date();
      const products = db.produk.filter(function (p) { return p.aktif !== false; })
        .map(function (p) { return enrichProduct(db, p, null, now); });
      const promos = db.promo.filter(function (x) {
        return x.aktif !== false && R.isActiveWindow(x.mulai, x.selesai, now);
      }).map(function (x) { return clone(x); });
      const openInfo = R.storeOpen(settings, now);
      return {
        produk: products,
        produk_promo: R.activePromoProducts(products, db.promo, null, now),
        kategori: clone(db.kategori),
        promo: promos,
        zona: clone(db.zona_ongkir.filter(function (z) { return z.aktif !== false; })),
        voucher_katalog: clone(db.voucher_katalog.filter(function (v) { return v.aktif !== false; })),
        kode_promo: clone(db.kode_promo.filter(function (k) {
          return k.aktif !== false &&
            R.isActiveWindow(k.mulai, k.selesai, now) &&
            !(Number(k.kuota || 0) > 0 && Number(k.terpakai || 0) >= Number(k.kuota));
        })),
        pengaturan: clone(settings),
        meta: {
          mode: 'demo',
          low_stock_threshold: settings.low_stock,
          server_time: nowIso(),
          store: CFG.STORE,
          versi_stok: db.meta.versi_stok,
          stok_diperbarui: db.meta.stok_diperbarui,
          toko_buka: openInfo.buka,
          toko_pesan: openInfo.pesan,
          backup_terakhir: db.meta.backup_terakhir || ''
        }
      };
    },

    stokLive: async function (params) {
      const opts = params || {};
      await delay(60);
      const db = loadDb();
      rebuildTodayDaily(db);
      saveDb(db);
      return stokLivePayload(db, opts.since);
    },

    trackOrder: async function (nota) {
      await delay(120);
      const db = loadDb();
      const order = db.pesanan.find(function (o) {
        return String(o.nota_id).toLowerCase() === String(nota || '').trim().toLowerCase();
      });
      if (!order) throw new Error('Nomor pesanan tidak ditemukan. Periksa kembali nota Anda.');
      return { order: enrichOrder(db, order) };
    },

    profile: async function (phone) {
      await delay(100);
      const db = loadDb();
      const customer = customerByPhone(db, phone);
      if (!customer) return { pelanggan: null, pesanan: [], voucher: [], poin_log: [], rutinitas: [], alert: [] };
      const orders = db.pesanan.filter(function (o) { return o.pelanggan_id === customer.id; })
        .sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); })
        .map(function (o) { return enrichOrder(db, o); });
      return {
        pelanggan: clone(customer),
        pesanan: orders,
        voucher: ownedVouchers(db, customer.id),
        poin_log: clone(db.poin_log.filter(function (l) { return l.pelanggan_id === customer.id; })
          .sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); })),
        rutinitas: clone(db.rutinitas.filter(function (r) { return r.pelanggan_id === customer.id; })),
        alert: clone(db.stok_alert.filter(function (a) { return a.pelanggan_id === customer.id; }))
      };
    },

    pointsData: async function (phone) {
      await delay(90);
      const db = loadDb();
      const customer = customerByPhone(db, phone);
      const katalog = db.voucher_katalog.filter(function (v) { return v.aktif !== false; });
      if (!customer) {
        return { pelanggan: null, poin: 0, katalog: clone(katalog), voucher: [], poin_log: [], progress: R.nextVoucherProgress(0, katalog) };
      }
      const poin = Number(customer.poin || 0);
      return {
        pelanggan: clone(customer),
        poin: poin,
        katalog: clone(katalog),
        voucher: ownedVouchers(db, customer.id),
        poin_log: clone(db.poin_log.filter(function (l) { return l.pelanggan_id === customer.id; })
          .sort(function (a, b) { return new Date(b.tanggal) - new Date(a.tanggal); })),
        progress: R.nextVoucherProgress(poin, katalog)
      };
    },

    redeemVoucher: async function (payload) {
      await delay(140);
      const db = loadDb();
      const customer = customerByPhone(db, payload && payload.telepon);
      if (!customer) throw new Error('Isi nama dan nomor telepon di halaman Akun terlebih dahulu.');
      const katalog = db.voucher_katalog.find(function (v) {
        return String(v.id) === String(payload.katalog_id) && v.aktif !== false;
      });
      if (!katalog) throw new Error('Voucher tidak tersedia.');
      const biaya = Number(katalog.poin_dibutuhkan || 0);
      const poin = Number(customer.poin || 0);
      if (poin < biaya) {
        throw new Error('Poin belum cukup. Butuh ' + (biaya - poin) + ' poin lagi.');
      }
      const before = poin;
      customer.poin = poin - biaya;
      customer.updated_at = nowIso();
      const now = new Date();
      const kode = 'VG-' + now.getTime().toString(36).toUpperCase().slice(-6) + '-' + Math.floor(100 + Math.random() * 900);
      const voucher = {
        id: kode,
        kode: kode,
        pelanggan_id: customer.id,
        katalog_id: katalog.id,
        status: 'tersedia',
        tgl_tukar: now.toISOString(),
        tgl_kedaluwarsa: new Date(now.getTime() + Number(katalog.masa_berlaku_hari || 30) * 86400000).toISOString(),
        nota_pakai: '',
        created_at: now.toISOString(),
        updated_at: now.toISOString()
      };
      db.voucher_pelanggan.push(voucher);
      db.poin_log.push({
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
      saveDb(db);
      return {
        voucher: clone(ownedVouchers(db, customer.id).find(function (v) { return v.kode === kode; })),
        pelanggan: clone(customer),
        poin: customer.poin,
        katalog: clone(katalog)
      };
    },

    subscribeAlert: async function (payload) {
      await delay(100);
      const db = loadDb();
      const produk = db.produk.find(function (p) { return String(p.id) === String(payload && payload.produk_id); });
      if (!produk) throw new Error('Produk tidak ditemukan.');
      const telepon = U.normalizePhone(payload.telepon);
      if (!U.phoneOk(telepon)) throw new Error('Nomor WhatsApp belum valid.');
      let alert = db.stok_alert.find(function (a) {
        return a.produk_id === produk.id && U.normalizePhone(a.telepon) === telepon;
      });
      if (!alert) {
        alert = {
          id: nextId(db, 'stok_alert', 'AL', 2),
          pelanggan_id: (customerByPhone(db, telepon) || {}).id || '',
          produk_id: produk.id,
          telepon: telepon,
          nama: String(payload.nama || '').trim() || 'Pelanggan',
          status: 'menunggu',
          created_at: nowIso(),
          updated_at: nowIso()
        };
        db.stok_alert.push(alert);
      } else {
        alert.status = produk.stok > 0 ? 'tersedia' : 'menunggu';
        alert.updated_at = nowIso();
      }
      saveDb(db);
      return { alert: clone(alert), produk: clone(produk) };
    },

    saveRoutine: async function (payload) {
      await delay(100);
      const db = loadDb();
      const customer = customerByPhone(db, payload && payload.telepon);
      if (!customer) throw new Error('Isi profil Anda terlebih dahulu agar belanja rutin tersimpan.');
      const items = (payload.items || []).map(function (it) {
        return { produk_id: String(it.produk_id), jumlah: Math.max(1, parseInt(it.jumlah, 10) || 1) };
      }).filter(function (it) {
        return db.produk.some(function (p) { return p.id === it.produk_id && p.aktif !== false; });
      });
      if (!items.length) throw new Error('Keranjang kosong, tidak ada yang bisa disimpan.');
      const nama = String(payload.nama || 'Belanja Rutin').trim().slice(0, 60);
      let routine = payload.id ? db.rutinitas.find(function (r) { return r.id === payload.id && r.pelanggan_id === customer.id; }) : null;
      if (routine) {
        routine.nama = nama;
        routine.items = items;
        routine.updated_at = nowIso();
      } else {
        routine = {
          id: 'RT-' + Date.now().toString(36).toUpperCase(),
          pelanggan_id: customer.id,
          nama: nama,
          items: items,
          created_at: nowIso(),
          updated_at: nowIso()
        };
        db.rutinitas.push(routine);
      }
      saveDb(db);
      return clone(routine);
    },

    deleteRoutine: async function (payload) {
      await delay(90);
      const db = loadDb();
      const customer = customerByPhone(db, payload && payload.telepon);
      if (!customer) throw new Error('Profil tidak ditemukan.');
      const id = payload.id;
      db.rutinitas = db.rutinitas.filter(function (r) {
        return !(r.id === id && r.pelanggan_id === customer.id);
      });
      saveDb(db);
      return { id: id };
    },

    ping: async function () {
      return { ok: true, mode: 'demo', server_time: nowIso() };
    }
  };

  W.MockDB = MockDB;
})(window.WGK = window.WGK || {});
