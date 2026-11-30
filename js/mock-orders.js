/* ==========================================================================
   Mock Database — Perubahan status pesanan, pembatalan, dan pengembalian
   ========================================================================== */
(function (W) {
  'use strict';

  const U = W.U;
  const R = W.Rules;
  const DB = W.MockDB;

  const TIMESTAMP_FIELD = {
    'Diterima': 'diterima_at',
    'Dikemas': 'dikemas_at',
    'Dalam Kurir': 'dikirim_at',
    'Tiba di Lokasi': 'tiba_at'
  };

  DB.updateOrderStatus = async function (nota, status) {
    await new Promise(function (r) { setTimeout(r, 130); });
    const H = DB._h;
    const db = H.loadDb();
    const order = db.pesanan.find(function (o) { return o.nota_id === nota; });
    if (!order) throw new Error('Pesanan tidak ditemukan.');

    const target = String(status || '').trim();
    const valid = U.STATUSES.concat(['Dibatalkan', 'Dikembalikan']);
    if (valid.indexOf(target) === -1) throw new Error('Status pesanan tidak valid.');
    if (target === order.status) return H.enrichOrder(db, order);
    if (!R.canTransition(order.status, target)) {
      throw new Error('Status tidak dapat diubah dari "' + order.status + '" ke "' + target + '".');
    }

    const timestamp = H.nowIso();
    const cancelled = R.isCancelStatus(target);
    if (cancelled) {
      DB._order.restoreStock(db, order);
      DB._order.restoreVoucher(db, order);
      DB._order.reversePoints(db, order);
      order.status = target;
      order.updated_at = timestamp;
    } else {
      const targetIndex = U.STATUSES.indexOf(target);
      U.STATUSES.slice(0, targetIndex + 1).forEach(function (s) {
        if (!order[TIMESTAMP_FIELD[s]]) order[TIMESTAMP_FIELD[s]] = timestamp;
      });
      order.status = target;
      order.updated_at = timestamp;
      if (target === 'Tiba di Lokasi') {
        DB._order.awardPoints(db, order);
      }
    }

    const tx = db.transaksi.find(function (t) { return t.nota_id === nota; });
    if (tx) {
      tx.status = target;
      if (cancelled) tx.total_bayar = Number(order.total_bayar || 0);
    }
    H.bumpStock(db, timestamp);
    H.rebuildTodayDaily(db);
    H.saveDb(db);
    return H.enrichOrder(db, order);
  };

  DB.cancelOrder = async function (nota, alasan) {
    const res = await DB.updateOrderStatus(nota, 'Dibatalkan');
    if (alasan) {
      const db = DB._h.loadDb();
      const order = db.pesanan.find(function (o) { return o.nota_id === nota; });
      if (order) {
        order.alasan_batal = String(alasan).slice(0, 300);
        order.updated_at = DB._h.nowIso();
        DB._h.saveDb(db);
      }
    }
    return res;
  };

  DB.returnOrder = async function (nota, alasan) {
    const res = await DB.updateOrderStatus(nota, 'Dikembalikan');
    if (alasan) {
      const db = DB._h.loadDb();
      const order = db.pesanan.find(function (o) { return o.nota_id === nota; });
      if (order) {
        order.alasan_batal = String(alasan).slice(0, 300);
        order.updated_at = DB._h.nowIso();
        DB._h.saveDb(db);
      }
    }
    return res;
  };
})(window.WGK = window.WGK || {});
