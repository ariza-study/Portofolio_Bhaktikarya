/* ==========================================================================
   Mock Database — Bon, pengingat stok, cadangan, ringkasan, dan kasir
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const DB = W.MockDB;
  const H = DB._h;
  const clone = H.clone;
  const nowIso = H.nowIso;

  DB.createBon = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 120); });
    const db = H.loadDb();
    const customer = db.pelanggan.find(function (c) { return c.id === payload.pelanggan_id; });
    if (!customer) throw new Error('Pilih pelanggan untuk bon ini.');
    const total = Number(payload.total);
    if (!(total > 0)) throw new Error('Nilai bon harus lebih dari 0.');
    const bon = {
      id: H.nextId(db, 'bon', 'BON-', 4),
      pelanggan_id: customer.id,
      nota_id: String(payload.nota_id || ''),
      total: total,
      sisa: total,
      status: 'belum',
      jatuh_tempo: String(payload.jatuh_tempo || ''),
      keterangan: String(payload.keterangan || 'Bon belanja').slice(0, 300),
      created_at: nowIso(),
      updated_at: nowIso()
    };
    db.bon.push(bon);
    H.saveDb(db);
    return clone(bon);
  };

  DB.payBon = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 110); });
    const db = H.loadDb();
    const bon = db.bon.find(function (b) { return b.id === payload.bon_id; });
    if (!bon) throw new Error('Bon tidak ditemukan.');
    if (bon.status === 'lunas') throw new Error('Bon ini sudah lunas.');
    const jumlah = Number(payload.jumlah);
    const sisa = Number(bon.sisa || 0);
    if (!(jumlah > 0)) throw new Error('Jumlah bayar harus lebih dari 0.');
    if (jumlah > sisa) throw new Error('Jumlah bayar melebihi sisa bon (' + U.rupiah(sisa) + ').');
    const bayar = {
      id: H.nextId(db, 'bon_bayar', 'BB-', 4),
      bon_id: bon.id,
      jumlah: jumlah,
      tanggal: payload.tanggal || nowIso(),
      keterangan: String(payload.keterangan || '').slice(0, 300),
      created_at: nowIso()
    };
    db.bon_bayar.push(bayar);
    bon.sisa = sisa - jumlah;
    bon.status = bon.sisa <= 0 ? 'lunas' : 'sebagian';
    bon.updated_at = nowIso();
    H.saveDb(db);
    return { bon: clone(bon), bayar: clone(bayar) };
  };

  DB.markCustomerType = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 100); });
    const db = H.loadDb();
    const customer = db.pelanggan.find(function (c) { return c.id === payload.pelanggan_id; });
    if (!customer) throw new Error('Pelanggan tidak ditemukan.');
    const tipe = String(payload.tipe || '').toLowerCase() === 'warung' ? 'warung' : 'umum';
    customer.tipe = tipe;
    customer.updated_at = nowIso();
    H.saveDb(db);
    return clone(customer);
  };

  DB.notifyAlert = async function (payload) {
    await new Promise(function (r) { setTimeout(r, 100); });
    const db = H.loadDb();
    const alert = db.stok_alert.find(function (a) { return a.id === payload.id; });
    if (!alert) throw new Error('Daftar tunggu tidak ditemukan.');
    const produk = db.produk.find(function (p) { return p.id === alert.produk_id; });
    if (!produk) throw new Error('Produk tidak ditemukan.');
    if (Number(produk.stok) <= 0) throw new Error('Stok produk ini masih kosong.');
    alert.status = 'diberitahu';
    alert.updated_at = nowIso();
    H.saveDb(db);
    const text = 'Halo ' + alert.nama + ', kabar baik! ' + produk.nama_produk +
      ' sudah tersedia lagi di ' + CFG.STORE.nama + '. Sisa ' + produk.stok + ' ' + (produk.satuan || 'pcs') +
      '. Harga ' + U.rupiah(produk.harga) + '. Pesan sekarang: ' + CFG.STORE.telepon;
    return {
      alert: clone(alert),
      produk: clone(produk),
      wa_link: R.whatsappLink(alert.telepon, text),
      pesan: text
    };
  };

  DB.deleteAlert = async function (id) {
    await new Promise(function (r) { setTimeout(r, 80); });
    const db = H.loadDb();
    db.stok_alert = db.stok_alert.filter(function (a) { return a.id !== id; });
    H.saveDb(db);
    return { id: id };
  };

  DB.backup = async function () {
    await new Promise(function (r) { setTimeout(r, 180); });
    const db = H.loadDb();
    const waktu = nowIso();
    const snapshot = {
      waktu: waktu,
      versi: db.meta.version,
      jumlah: {
        produk: db.produk.length,
        pesanan: db.pesanan.length,
        pelanggan: db.pelanggan.length,
        stok_log: db.stok_log.length,
        promo: db.promo.length
      },
      db: clone(db)
    };
    U.storage.set(W.MockSeed.BACKUP_KEY, snapshot);
    db.meta.backup_terakhir = waktu;
    db.backup_log = db.backup_log || [];
    db.backup_log.unshift({ id: 'BK-' + Date.now().toString(36).toUpperCase(), waktu: waktu, nama: 'Cadangan demo (localStorage)', jumlah: snapshot.jumlah });
    db.backup_log = db.backup_log.slice(0, 20);
    H.saveDb(db);
    return { waktu: waktu, nama: 'Cadangan demo (localStorage)', jumlah: snapshot.jumlah };
  };

  DB.dailySummary = async function () {
    await new Promise(function (r) { setTimeout(r, 160); });
    const db = H.loadDb();
    const today = U.localDateKey(new Date());
    const orders = db.pesanan.filter(function (o) {
      return R.dateKey(o.tanggal) === today && !R.isCancelStatus(o.status);
    });
    const omset = orders.reduce(function (s, o) { return s + Number(o.total_bayar || 0); }, 0);
    const qtyMap = {};
    orders.forEach(function (o) {
      (o.items || db.pesanan_detail.filter(function (d) { return d.nota_id === o.nota_id; })).forEach(function (it) {
        qtyMap[it.produk_id] = (qtyMap[it.produk_id] || 0) + Number(it.jumlah || 0);
      });
    });
    const top = Object.keys(qtyMap).map(function (id) {
      const p = db.produk.find(function (x) { return x.id === id; }) || {};
      return { nama: p.nama_produk || id, jumlah: qtyMap[id] };
    }).sort(function (a, b) { return b.jumlah - a.jumlah; }).slice(0, 5);
    const settings = H.settingsOf(db);
    const restock = db.produk.filter(function (p) {
      return p.aktif !== false && Number(p.stok) <= settings.low_stock;
    }).sort(function (a, b) { return Number(a.stok) - Number(b.stok); })
      .map(function (p) { return p.nama_produk + ' (sisa ' + p.stok + ')'; });
    const lines = [
      '*Ringkasan ' + CFG.STORE.nama + '*',
      U.todayLong(),
      'Omset: ' + U.rupiah(omset),
      'Jumlah pesanan: ' + orders.length,
      '',
      'Terlaris hari ini:'
    ];
    if (top.length) top.forEach(function (t, i) { lines.push((i + 1) + '. ' + t.nama + ' — ' + t.jumlah + ' pcs'); });
    else lines.push('- Belum ada penjualan.');
    lines.push('');
    lines.push('Perlu restock:');
    if (restock.length) restock.slice(0, 8).forEach(function (r) { lines.push('- ' + r); });
    else lines.push('- Semua stok aman.');
    const text = lines.join('\n');
    return {
      tanggal: today,
      omset: omset,
      jumlah_pesanan: orders.length,
      top: top,
      restock: restock,
      pesan: text,
      wa_link: R.whatsappLink(CFG.STORE.whatsapp, text),
      email_opsional: true
    };
  };

  DB.kasirCheckout = async function (payload) {
    const input = Object.assign({}, payload, {
      sumber: 'kasir',
      metode_kirim: 'ambil',
      request_id: payload.request_id || ('KASIR-' + Date.now().toString(36).toUpperCase())
    });
    return DB.checkout(input);
  };
})(window.WGK = window.WGK || {});
