/* ==========================================================================
   API Adapter — Mode Demo <-> Google Apps Script
   Semua aksi baru tersedia di kedua mode.
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;

  function remoteUrl(action, params) {
    const url = new URL(CFG.API_URL);
    url.searchParams.set('action', action);
    Object.keys(params || {}).forEach(function (key) {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        url.searchParams.set(key, params[key]);
      }
    });
    return url.toString();
  }

  async function parseResponse(res) {
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      if (/<html/i.test(text)) {
        throw new Error('Respons API bukan JSON. Pastikan Web App Google Apps Script sudah dideploy dengan akses "Anyone" dan URL berakhiran /exec.');
      }
      throw new Error('Respons API tidak dapat dibaca.');
    }
    if (!json.ok) {
      const err = new Error(json.error || 'Permintaan API gagal.');
      if (json.code) err.code = json.code;
      throw err;
    }
    return json.data;
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, timeoutMs || 25000);
    try {
      const res = await fetch(url, Object.assign({}, options, {
        signal: controller.signal,
        redirect: 'follow',
        cache: 'no-store'
      }));
      if (!res.ok) throw new Error('Server API membalas dengan kode HTTP ' + res.status + '.');
      return await parseResponse(res);
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Koneksi ke API melebihi batas waktu. Periksa koneksi internet Anda.');
      }
      if (err instanceof TypeError) {
        throw new Error('Tidak dapat terhubung ke Google Apps Script. Periksa API_URL, akses deploy, dan koneksi internet.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function get(action, params) {
    return fetchWithTimeout(remoteUrl(action, params), { method: 'GET' });
  }

  async function post(action, data) {
    const body = Object.assign({ action: action }, data || {});
    return fetchWithTimeout(remoteUrl('post', {}), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
  }

  function isDemo() {
    return !CFG.API_URL || !!CFG.DEMO_MODE;
  }

  function adminGuard() {
    if (isDemo()) return;
    if (!CFG.ADMIN_KEY) throw new Error('ADMIN_KEY belum diatur pada js/config.js.');
  }

  function demo() {
    if (!W.MockDB) throw new Error('Database demo belum siap. Muat ulang halaman.');
    return W.MockDB;
  }

  const API = {
    isDemo: function () { return isDemo(); },

    bootstrap: async function () {
      if (isDemo()) return demo().bootstrap();
      return get('bootstrap');
    },

    stokLive: async function (since) {
      if (isDemo()) return demo().stokLive({ since: since });
      return get('stok_live', { since: since || '', t: Date.now() });
    },

    trackOrder: async function (nota) {
      if (!nota) throw new Error('Nomor pesanan wajib diisi.');
      if (isDemo()) return demo().trackOrder(nota);
      return get('track', { nota: nota });
    },

    getProfile: async function (phone) {
      if (!phone) return { pelanggan: null, pesanan: [] };
      if (isDemo()) return demo().profile(phone);
      return get('profile', { phone: U.normalizePhone(phone) });
    },

    pointsData: async function (phone) {
      if (!phone) return { pelanggan: null, poin: 0, katalog: [], voucher: [], poin_log: [] };
      if (isDemo()) return demo().pointsData(phone);
      return get('poin', { phone: U.normalizePhone(phone) });
    },

    redeemVoucher: async function (payload) {
      if (isDemo()) return demo().redeemVoucher(payload);
      return post('redeemVoucher', payload);
    },

    checkout: async function (payload) {
      if (isDemo()) return demo().checkout(payload);
      return post('checkout', payload);
    },

    kasirCheckout: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().kasirCheckout(payload);
      return post('kasirCheckout', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    saveRoutine: async function (payload) {
      if (isDemo()) return demo().saveRoutine(payload);
      return post('saveRoutine', payload);
    },

    deleteRoutine: async function (payload) {
      if (isDemo()) return demo().deleteRoutine(payload);
      return post('deleteRoutine', payload);
    },

    subscribeAlert: async function (payload) {
      if (isDemo()) return demo().subscribeAlert(payload);
      return post('subscribeAlert', payload);
    },

    adminData: async function () {
      adminGuard();
      if (isDemo()) return demo().adminData();
      return get('admin', { key: CFG.ADMIN_KEY, t: Date.now() });
    },

    saveProduct: async function (produk) {
      adminGuard();
      if (isDemo()) return demo().saveProduct(produk);
      return post('saveProduct', { key: CFG.ADMIN_KEY, produk: produk });
    },

    deleteProduct: async function (id) {
      adminGuard();
      if (isDemo()) return demo().deleteProduct(id);
      return post('deleteProduct', { key: CFG.ADMIN_KEY, id: id });
    },

    stockMutation: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().stockMutation(payload);
      return post('stockMutation', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    updateOrderStatus: async function (nota, status, extra) {
      adminGuard();
      if (isDemo()) return demo().updateOrderStatus(nota, status);
      return post('updateOrderStatus', Object.assign({ key: CFG.ADMIN_KEY, nota_id: nota, status: status }, extra || {}));
    },

    cancelOrder: async function (nota, alasan) {
      adminGuard();
      if (isDemo()) return demo().cancelOrder(nota, alasan);
      return post('cancelOrder', { key: CFG.ADMIN_KEY, nota_id: nota, alasan: alasan || '' });
    },

    returnOrder: async function (nota, alasan) {
      adminGuard();
      if (isDemo()) return demo().returnOrder(nota, alasan);
      return post('returnOrder', { key: CFG.ADMIN_KEY, nota_id: nota, alasan: alasan || '' });
    },

    savePromo: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().savePromo(payload);
      return post('savePromo', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    stopPromo: async function (id) {
      adminGuard();
      if (isDemo()) return demo().stopPromo(id);
      return post('stopPromo', { key: CFG.ADMIN_KEY, id: id });
    },

    deletePromo: async function (id) {
      adminGuard();
      if (isDemo()) return demo().deletePromo(id);
      return post('deletePromo', { key: CFG.ADMIN_KEY, id: id });
    },

    saveVoucherKatalog: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().saveVoucherKatalog(payload);
      return post('saveVoucherKatalog', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    saveSettings: async function (settings) {
      adminGuard();
      if (isDemo()) return demo().saveSettings(settings);
      return post('saveSettings', { key: CFG.ADMIN_KEY, settings: settings });
    },

    saveZona: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().saveZona(payload);
      return post('saveZona', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    saveKodePromo: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().saveKodePromo(payload);
      return post('saveKodePromo', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    stopKodePromo: async function (id) {
      adminGuard();
      if (isDemo()) return demo().stopKodePromo(id);
      return post('stopKodePromo', { key: CFG.ADMIN_KEY, id: id });
    },

    createBon: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().createBon(payload);
      return post('createBon', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    payBon: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().payBon(payload);
      return post('payBon', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    markCustomerType: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().markCustomerType(payload);
      return post('markCustomerType', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    notifyAlert: async function (payload) {
      adminGuard();
      if (isDemo()) return demo().notifyAlert(payload);
      return post('notifyAlert', Object.assign({ key: CFG.ADMIN_KEY }, payload));
    },

    deleteAlert: async function (id) {
      adminGuard();
      if (isDemo()) return demo().deleteAlert(id);
      return post('deleteAlert', { key: CFG.ADMIN_KEY, id: id });
    },

    backup: async function () {
      adminGuard();
      if (isDemo()) return demo().backup();
      return post('backup', { key: CFG.ADMIN_KEY });
    },

    dailySummary: async function () {
      adminGuard();
      if (isDemo()) return demo().dailySummary();
      return get('daily_summary', { key: CFG.ADMIN_KEY, t: Date.now() });
    },

    ping: async function () {
      if (isDemo()) return { ok: true, mode: 'demo' };
      return get('ping');
    },

    resetDemo: function () {
      if (!isDemo()) throw new Error('Reset hanya tersedia di mode demo.');
      return demo().reset();
    }
  };

  W.API = API;
})(window.WGK = window.WGK || {});
