/* ==========================================================================
   Storefront — inti aplikasi (state, rute, keranjang, polling stok)
   --------------------------------------------------------------------------
   File ini mengatur alur halaman pelanggan. Semua angka uang tetap dihitung
   ulang di server; angka di layar hanya pratinjau.
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const API = W.API;
  const App = {};

  const PAGE_TITLES = {
    beranda: 'Warung Grosir Bhakti Karya',
    katalog: 'Katalog Produk — Warung Grosir Bhakti Karya',
    promo: 'Promo — Bhakti Karya',
    keranjang: 'Keranjang — Bhakti Karya',
    checkout: 'Checkout — Bhakti Karya',
    pesanan: 'Pesanan Saya — Bhakti Karya',
    akun: 'Akun & Bantuan — Bhakti Karya',
    poin: 'Poin Saya — Bhakti Karya'
  };

  function defaultProfile() {
    return {
      nama_lengkap: '',
      telepon: '',
      alamat: '',
      kecamatan: (CFG.STORE && CFG.STORE.kecamatan) || 'Tapos',
      kelurahan: (CFG.STORE && CFG.STORE.kelurahan) || 'Cilangkap'
    };
  }

  const state = {
    ready: false,
    page: 'beranda',
    catalog: [],
    categories: [],
    promos: [],
    promoProducts: [],
    zones: [],
    voucherCatalog: [],
    kodePromoList: [],
    settings: R.mergeSettings(CFG.SETTINGS),
    meta: {},
    cart: [],
    cartNotes: [],
    cartDetail: { id: '', jumlah: 1 },
    profile: defaultProfile(),
    customer: null,
    orders: [],
    vouchers: [],
    poinLog: [],
    points: 0,
    pointsProgress: null,
    routines: [],
    alerts: [],
    stockMap: {},
    stockFlash: {},
    stockPayload: null,
    liveSince: '',
    liveTimer: null,
    liveFailures: 0,
    polling: false,
    conn: 'online',
    search: '',
    category: 'semua',
    sort: 'populer',
    promoCategory: 'semua',
    trackingOrder: null,
    lastOrder: null,
    checkout: {
      metode: 'antar',
      location: null,
      village: (CFG.STORE && CFG.STORE.kelurahan) || 'Cilangkap',
      voucherKode: '',
      kodePromo: '',
      kodePromoDiskon: 0,
      ongkir: 0,
      jarak: null,
      quote: null,
      requestId: '',
      submitting: false
    },
    tourStep: 0,
    filters: { promoOnly: false }
  };

  App.state = state;
  App.views = {};
  App.checkout = {};

  /* ------------------------------ Utilitas -------------------------------- */
  App.$ = function (id) { return document.getElementById(id); };

  App.productById = function (id) {
    return state.catalog.find(function (p) { return String(p.id) === String(id); }) || null;
  };

  App.categoryName = function (id) {
    const cat = state.categories.find(function (k) { return k.id === id; });
    return cat ? cat.nama_kategori : 'Lainnya';
  };

  App.storeOpen = function () {
    return R.storeOpen(state.settings, new Date());
  };

  App.cartQty = function () {
    return U.cartCount(state.cart);
  };

  App.lines = function () {
    return state.cart.map(function (item) {
      const p = App.productById(item.produk_id);
      if (!p) return null;
      const qty = Math.max(0, Number(item.jumlah || 0));
      const normal = Number(p.harga_normal !== undefined ? p.harga_normal : p.harga) || 0;
      const efektif = Number(p.harga_efektif !== undefined ? p.harga_efektif : p.harga) || 0;
      const diskon = Math.max(0, Number(p.total_diskon !== undefined ? p.total_diskon : normal - efektif)) || 0;
      return {
        produk: p,
        produk_id: p.id,
        nama_produk: p.nama_produk,
        gambar: p.gambar,
        satuan: p.satuan,
        jumlah: qty,
        harga_normal: normal,
        harga_satuan: efektif,
        harga_efektif: efektif,
        diskon_promo: diskon,
        promo_badge: p.promo_badge || '',
        subtotal: efektif * qty
      };
    }).filter(function (line) { return line && line.jumlah > 0; });
  };

  App.totals = function () {
    const lines = App.lines();
    const subtotal = lines.reduce(function (s, l) { return s + l.harga_normal * l.jumlah; }, 0);
    const diskon = lines.reduce(function (s, l) { return s + l.diskon_promo * l.jumlah; }, 0);
    const after = Math.max(0, subtotal - diskon);
    return {
      lines: lines,
      subtotal: subtotal,
      diskon_promo: diskon,
      subtotal_setelah_promo: after,
      total: after,
      count: lines.reduce(function (s, l) { return s + l.jumlah; }, 0)
    };
  };

  /* ------------------------------ Rute ------------------------------------ */
  App.go = function (page, opts) {
    let target = PAGE_TITLES[page] ? page : 'beranda';
    const options = opts || {};
    if (page === 'katalog') {
      target = 'beranda';
      state.page = 'katalog';
      document.querySelectorAll('[data-page-view]').forEach(function (el) {
        el.classList.toggle('hidden', el.getAttribute('data-page-view') !== 'beranda');
      });
      document.querySelectorAll('[data-page]').forEach(function (el) {
        const on = el.getAttribute('data-page') === 'katalog' || el.getAttribute('data-page') === 'beranda';
        el.classList.toggle('active', el.getAttribute('data-page') === 'katalog');
        if (el.classList.contains('nav-link')) el.setAttribute('aria-current', el.getAttribute('data-page') === 'katalog' ? 'page' : 'false');
      });
      document.title = PAGE_TITLES.katalog;
      if (options.hash !== false) {
        try { history.replaceState(null, '', '#katalog'); } catch (e) {}
      }
      App.views.renderHome();
      const grid = document.getElementById('productGrid') || document.getElementById('searchInput');
      if (grid && !options.noScroll) {
        setTimeout(function () { grid.scrollIntoView({ behavior: 'smooth' }); }, 80);
      }
      App.updateCartBadge();
      return;
    }

    if (target === 'checkout' && !state.cart.length) {
      U.toast('Keranjang masih kosong. Pilih barang dulu, ya.', 'warning');
      page = 'keranjang';
    }
    if (target === 'poin') App.refreshPoints(true);
    state.page = page;
    document.querySelectorAll('[data-page-view]').forEach(function (el) {
      el.classList.toggle('hidden', el.getAttribute('data-page-view') !== page);
    });
    document.querySelectorAll('[data-page]').forEach(function (el) {
      const on = el.getAttribute('data-page') === page;
      el.classList.toggle('active', on);
      if (el.classList.contains('nav-link')) el.setAttribute('aria-current', on ? 'page' : 'false');
    });
    document.title = PAGE_TITLES[page] || PAGE_TITLES.beranda;
    if (options.hash !== false) {
      try { history.replaceState(null, '', '#' + page); } catch (e) {}
    }
    if (!options.noScroll) U.scrollTop('smooth');

    if (page === 'beranda') App.views.renderHome();
    if (page === 'promo') App.views.renderPromo();
    if (page === 'keranjang') App.views.renderCart();
    if (page === 'checkout') App.checkout.render();
    if (page === 'pesanan') App.views.renderOrders();
    if (page === 'akun') App.views.renderProfile();
    if (page === 'poin') App.views.renderPoints();
    App.updateCartBadge();
  };

  App.pageFromHash = function () {
    const hash = String(location.hash || '').replace('#', '');
    return PAGE_TITLES[hash] ? hash : 'beranda';
  };

  /* --------------------------- Keranjang ---------------------------------- */
  App.persistCart = function () {
    U.storage.set(CFG.CART_KEY, state.cart);
    App.updateCartBadge();
  };

  App.updateCartBadge = function () {
    const count = App.cartQty();
    ['cartBadgeTop', 'navCartBadge'].forEach(function (id) {
      const el = App.$(id);
      if (!el) return;
      el.textContent = count > 99 ? '99+' : String(count);
      el.classList.toggle('hidden', count === 0);
    });
  };

  App.reconcileCart = function (notify) {
    const notes = [];
    const next = [];
    state.cart.forEach(function (item) {
      const p = App.productById(item.produk_id);
      if (!p || p.aktif === false) {
        notes.push('Salah satu barang sudah tidak dijual dan dihapus dari keranjang.');
        return;
      }
      let qty = Math.max(1, parseInt(item.jumlah, 10) || 1);
      if (Number(p.stok) <= 0) {
        notes.push('"' + p.nama_produk + '" sudah habis, dihapus dari keranjang.');
        return;
      }
      if (qty > Number(p.stok)) {
        notes.push('Stok "' + p.nama_produk + '" tinggal ' + p.stok + '. Jumlah disesuaikan.');
        qty = Number(p.stok);
      }
      next.push({ produk_id: p.id, jumlah: qty });
    });
    const changed = notes.length > 0 ||
      next.length !== state.cart.length ||
      next.some(function (item, i) { return !state.cart[i] || state.cart[i].jumlah !== item.jumlah; });
    state.cart = next;
    if (notes.length) {
      state.cartNotes = notes;
      if (notify) U.toast(notes[0], 'warning', 'Stok berubah');
    }
    if (changed) {
      App.persistCart();
      App.invalidateRequest();
    }
    return changed;
  };

  App.invalidateRequest = function () {
    state.checkout.requestId = '';
    U.storage.remove(CFG.REQUEST_KEY);
  };

  App.requestId = function () {
    if (!state.checkout.requestId) {
      state.checkout.requestId = U.uid('REQ');
      U.storage.set(CFG.REQUEST_KEY, {
        id: state.checkout.requestId,
        dibuat: new Date().toISOString()
      });
    }
    return state.checkout.requestId;
  };

  App.addToCart = function (id, qty) {
    const p = App.productById(id);
    if (!p) {
      U.toast('Barang tidak ditemukan. Coba segarkan halaman.', 'error');
      return false;
    }
    if (Number(p.stok) <= 0) {
      U.toast('"' + p.nama_produk + '" sedang habis. Kami bisa kabari Anda saat tersedia.', 'warning', 'Stok habis');
      App.openAlertModal(id);
      return false;
    }
    const amount = Math.max(1, parseInt(qty, 10) || 1);
    const item = state.cart.find(function (x) { return String(x.produk_id) === String(id); });
    const current = item ? Number(item.jumlah || 0) : 0;
    const next = Math.min(Number(p.stok), current + amount);
    if (next === current) {
      U.toast('Jumlah sudah mencapai stok yang tersedia (' + p.stok + ').', 'warning');
      return false;
    }
    if (item) item.jumlah = next;
    else state.cart.push({ produk_id: p.id, jumlah: next });
    state.cartNotes = [];
    App.persistCart();
    App.invalidateRequest();
    U.toast(p.nama_produk + ' masuk keranjang (' + next + ').', 'success', 'Ditambahkan');
    App.views.renderCatalog();
    App.updateCartBadge();
    if (state.page === 'keranjang') App.views.renderCart();
    return true;
  };

  App.buyDirect = function (id, qty) {
    const p = App.productById(id);
    if (!p) {
      U.toast('Barang tidak ditemukan. Coba segarkan halaman.', 'error');
      return;
    }
    if (Number(p.stok) <= 0) {
      U.toast('"' + p.nama_produk + '" sedang habis. Kami bisa kabari Anda saat tersedia.', 'warning', 'Stok habis');
      App.openAlertModal(id);
      return;
    }
    const amount = Math.max(1, parseInt(qty, 10) || 1);
    const item = state.cart.find(function (x) { return String(x.produk_id) === String(id); });
    if (!item) {
      const added = Math.min(Number(p.stok), amount);
      state.cart.push({ produk_id: p.id, jumlah: added });
    } else {
      item.jumlah = Math.min(Number(p.stok), Math.max(item.jumlah, amount));
    }
    state.cartNotes = [];
    App.persistCart();
    App.invalidateRequest();
    App.updateCartBadge();
    U.closeModal('productModal');
    App.go('checkout');
  };

  App.changeQty = function (id, delta) {
    const p = App.productById(id);
    const item = state.cart.find(function (x) { return String(x.produk_id) === String(id); });
    if (!p || !item) return;
    const next = Number(item.jumlah || 0) + Number(delta || 0);
    if (next <= 0) {
      App.removeItem(id);
      return;
    }
    if (next > Number(p.stok)) {
      U.toast('Stok tinggal ' + p.stok + ' ' + (p.satuan || 'pcs') + '.', 'warning');
      item.jumlah = Number(p.stok);
    } else {
      item.jumlah = next;
    }
    App.persistCart();
    App.invalidateRequest();
    state.cartNotes = [];
    App.views.renderCart();
    App.views.renderCatalog();
    if (state.page === 'checkout') App.checkout.render();
  };

  App.removeItem = function (id) {
    state.cart = state.cart.filter(function (x) { return String(x.produk_id) !== String(id); });
    state.cartNotes = [];
    App.persistCart();
    App.invalidateRequest();
    App.views.renderCart();
    App.views.renderCatalog();
    if (state.page === 'checkout') {
      if (!state.cart.length) App.go('keranjang');
      else App.checkout.render();
    }
  };

  App.clearCart = async function () {
    if (!state.cart.length) return;
    const ok = await U.confirm({
      title: 'Kosongkan keranjang?',
      message: 'Semua barang di keranjang akan dihapus. Tindakan ini tidak bisa dibatalkan.',
      confirmText: 'Ya, kosongkan',
      cancelText: 'Batal',
      danger: true,
      icon: 'trash'
    });
    if (!ok) return;
    state.cart = [];
    state.cartNotes = [];
    state.checkout.voucherKode = '';
    App.persistCart();
    App.invalidateRequest();
    App.views.renderCart();
    App.views.renderCatalog();
    U.toast('Keranjang sudah dikosongkan.', 'info');
  };

  App.startCheckout = function () {
    App.reconcileCart(true);
    if (!state.cart.length) {
      U.toast('Pilih barang dulu sebelum checkout.', 'warning');
      App.go('beranda');
      return;
    }
    App.invalidateRequest();
    App.go('checkout');
  };

  /* --------------------------- Profil & poin ------------------------------ */
  App.saveProfileLocal = function (patch) {
    state.profile = Object.assign({}, defaultProfile(), state.profile, patch || {});
    state.profile.telepon = U.normalizePhone(state.profile.telepon);
    U.storage.set(CFG.PROFILE_KEY, state.profile);
    return state.profile;
  };

  App.loadProfile = async function (showToast) {
    const phone = String(state.profile.telepon || '').trim();
    if (!U.phoneOk(phone)) {
      state.customer = null;
      state.orders = [];
      state.vouchers = [];
      state.poinLog = [];
      state.points = 0;
      state.routines = [];
      state.alerts = [];
      state.pointsProgress = R.nextVoucherProgress(0, state.voucherCatalog);
      if (showToast) U.toast('Isi nomor WhatsApp di halaman Akun terlebih dahulu.', 'info');
      App.views.renderProfile();
      App.views.renderPoints();
      return;
    }
    try {
      const results = await Promise.all([
        API.getProfile(phone),
        API.pointsData(phone)
      ]);
      const prof = results[0] || {};
      const pts = results[1] || {};
      if (prof.pelanggan) {
        state.customer = prof.pelanggan;
        state.profile = Object.assign({}, state.profile, {
          nama_lengkap: prof.pelanggan.nama_lengkap || state.profile.nama_lengkap,
          telepon: U.normalizePhone(prof.pelanggan.telepon || phone),
          alamat: prof.pelanggan.alamat || state.profile.alamat,
          kecamatan: prof.pelanggan.kecamatan || state.profile.kecamatan,
          kelurahan: prof.pelanggan.kelurahan || state.profile.kelurahan
        });
        U.storage.set(CFG.PROFILE_KEY, state.profile);
        state.orders = prof.pesanan || [];
        state.routines = prof.rutinitas || [];
        state.alerts = prof.alert || [];
      } else {
        state.customer = null;
        state.orders = [];
        state.routines = [];
        state.alerts = [];
      }
      state.points = Number(pts.poin || (state.customer && state.customer.poin) || 0);
      state.pointsProgress = pts.progress || R.nextVoucherProgress(state.points, state.voucherCatalog);
      state.vouchers = pts.voucher || prof.voucher || [];
      state.poinLog = pts.poin_log || prof.poin_log || [];
      if (showToast) U.toast('Data akun sudah diperbarui.', 'success');
    } catch (err) {
      if (showToast) U.errorToast(err.message, function () { App.loadProfile(true); });
    }
    App.views.renderProfile();
    App.views.renderOrders();
    App.views.renderPoints();
    App.views.renderHome();
  };

  App.refreshPoints = function (silent) {
    const phone = state.profile.telepon;
    if (!U.phoneOk(phone)) return Promise.resolve();
    return API.pointsData(phone).then(function (pts) {
      state.points = Number(pts.poin || 0);
      state.pointsProgress = pts.progress || R.nextVoucherProgress(state.points, state.voucherCatalog);
      state.vouchers = pts.voucher || [];
      state.poinLog = pts.poin_log || [];
      if (pts.pelanggan) state.customer = pts.pelanggan;
      App.views.renderPoints();
      App.views.renderProfile();
    }).catch(function (err) {
      if (!silent) U.errorToast(err.message, function () { App.refreshPoints(false); });
    });
  };

  App.redeemVoucher = async function (katalogId) {
    if (!U.phoneOk(state.profile.telepon)) {
      U.toast('Isi nama dan nomor WhatsApp di halaman Akun dulu.', 'warning');
      App.go('akun');
      return;
    }
    const item = state.voucherCatalog.find(function (v) { return String(v.id) === String(katalogId); });
    if (!item) return;
    if (state.points < Number(item.poin_dibutuhkan || 0)) {
      U.toast('Poin belum cukup. Butuh ' + (Number(item.poin_dibutuhkan) - state.points) + ' poin lagi.', 'warning');
      return;
    }
    const ok = await U.confirm({
      title: 'Tukar ' + item.poin_dibutuhkan + ' poin?',
      message: 'Anda akan mendapat ' + item.nama + '. Voucher hanya bisa dipakai satu kali dan tidak bisa digabung.',
      confirmText: 'Ya, tukar sekarang',
      cancelText: 'Batal'
    });
    if (!ok) return;
    try {
      await API.redeemVoucher({ telepon: state.profile.telepon, katalog_id: item.id });
      U.toast('Voucher berhasil ditukar. Lihat di daftar Voucher Saya.', 'success', 'Berhasil');
      await App.refreshPoints(true);
      App.views.renderPoints();
    } catch (err) {
      U.errorToast(err.message, function () { App.redeemVoucher(katalogId); });
    }
  };

  /* --------------------------- Rutinitas ---------------------------------- */
  App.saveRoutineFromCart = async function () {
    if (!U.phoneOk(state.profile.telepon)) {
      U.toast('Isi nama dan nomor WhatsApp di halaman Akun agar belanja rutin tersimpan.', 'warning');
      App.go('akun');
      return;
    }
    if (!state.cart.length) {
      U.toast('Keranjang masih kosong.', 'warning');
      return;
    }
    const ok = await U.confirm({
      title: 'Simpan jadi Belanja Bulanan?',
      message: 'Isi keranjang saat ini (' + App.cartQty() + ' barang) akan disimpan sebagai daftar rutin yang bisa dipesan ulang sekali klik.',
      confirmText: 'Ya, simpan',
      cancelText: 'Batal',
      icon: 'book-open'
    });
    if (!ok) return;
    try {
      const existing = state.routines.find(function (r) { return r.nama === 'Belanja Bulanan'; });
      await API.saveRoutine({
        telepon: state.profile.telepon,
        id: existing ? existing.id : '',
        nama: 'Belanja Bulanan',
        items: state.cart.map(function (x) { return { produk_id: x.produk_id, jumlah: x.jumlah }; })
      });
      U.toast('Belanja Bulanan tersimpan di halaman Akun.', 'success');
      await App.loadProfile(false);
    } catch (err) {
      U.errorToast(err.message, function () { App.saveRoutineFromCart(); });
    }
  };

  function fillCartFromItems(items, title) {
    const notes = [];
    const next = [];
    (items || []).forEach(function (it) {
      const p = App.productById(it.produk_id);
      if (!p) { notes.push('Salah satu barang sudah tidak dijual.'); return; }
      if (Number(p.stok) <= 0) { notes.push('"' + p.nama_produk + '" sedang habis dan dilewati.'); return; }
      const qty = Math.min(Number(p.stok), Math.max(1, Number(it.jumlah || 1)));
      if (qty < Number(it.jumlah || 1)) notes.push('"' + p.nama_produk + '" disesuaikan ke sisa stok ' + qty + '.');
      next.push({ produk_id: p.id, jumlah: qty });
    });
    if (!next.length) {
      U.toast('Semua barang di daftar ini sedang habis.', 'warning', 'Belum bisa dipesan');
      return false;
    }
    state.cart = next;
    state.cartNotes = notes;
    App.persistCart();
    App.invalidateRequest();
    U.toast(notes.length ? notes[0] : (title || 'Keranjang sudah diisi ulang.'), notes.length ? 'warning' : 'success');
    App.go('keranjang');
    return true;
  }

  App.reorderOrder = async function (notaId) {
    const order = (state.orders || []).find(function (o) { return String(o.nota_id) === String(notaId); });
    if (!order) {
      U.toast('Pesanan tidak ditemukan. Muat ulang halaman Pesanan.', 'warning');
      return;
    }
    const ok = await U.confirm({
      title: 'Pesan lagi ' + order.nota_id + '?',
      message: 'Isi keranjang akan diganti dengan barang dari pesanan ini. Harga dan stok diperiksa ulang otomatis.',
      confirmText: 'Ya, isi keranjang',
      cancelText: 'Batal',
      icon: 'rotate'
    });
    if (!ok) return;
    fillCartFromItems(order.items, 'Keranjang sudah diisi dari pesanan ' + order.nota_id + '.');
  };

  App.reorderRoutine = async function (routineId) {
    const routine = state.routines.find(function (r) { return String(r.id) === String(routineId); });
    if (!routine) return;
    const ok = await U.confirm({
      title: 'Pesan ulang ' + routine.nama + '?',
      message: 'Isi keranjang akan diganti dengan daftar ini. Harga dan stok diperiksa ulang otomatis.',
      confirmText: 'Ya, isi keranjang',
      cancelText: 'Batal',
      icon: 'rotate'
    });
    if (!ok) return;
    fillCartFromItems(routine.items, 'Keranjang sudah diisi ulang.');
  };

  App.deleteRoutine = async function (id) {
    const ok = await U.confirm({
      title: 'Hapus daftar belanja?',
      message: 'Daftar rutin ini akan dihapus. Keranjang Anda tidak terpengaruh.',
      confirmText: 'Ya, hapus',
      cancelText: 'Batal',
      danger: true,
      icon: 'trash'
    });
    if (!ok) return;
    try {
      await API.deleteRoutine({ telepon: state.profile.telepon, id: id });
      U.toast('Daftar belanja dihapus.', 'info');
      await App.loadProfile(false);
    } catch (err) {
      U.errorToast(err.message, function () { App.deleteRoutine(id); });
    }
  };

  /* --------------------------- Stok & polling ----------------------------- */
  App.setConn = function (kind) {
    state.conn = kind;
    const dot = document.getElementById('connDot');
    if (dot) {
      dot.classList.remove('offline', 'stale');
      if (kind === 'offline') dot.classList.add('offline');
      if (kind === 'stale') dot.classList.add('stale');
    }
    const text = document.getElementById('connText');
    if (text) {
      text.textContent = kind === 'online' ? 'Tersambung' : kind === 'stale' ? 'Lambat' : 'Terputus';
    }
  };

  App.applyStockPayload = function (payload, notify) {
    if (!payload || !payload.produk) return;
    const now = Date.now();
    let changed = false;
    const changedIds = [];
    payload.produk.forEach(function (row) {
      const p = App.productById(row.id);
      if (!p) return;
      const before = Number(p.stok);
      p.stok = Number(row.sisa || 0);
      p.stok_awal_hari = Number(row.stok_awal_hari || 0);
      p.masuk_hari = Number(row.masuk_hari || 0);
      p.keluar_hari = Number(row.keluar_hari || 0);
      const meta = R.stockStatus(p.stok, state.settings.low_stock);
      p.stok_status = meta.label;
      p.stok_key = meta.key;
      p.stok_hint = R.stockHint(p.stok);
      if (before !== p.stok) {
        changed = true;
        changedIds.push(p.id);
        state.stockFlash[p.id] = { arah: p.stok > before ? 'up' : 'down', at: now };
      }
    });
    state.stockPayload = payload;
    if (payload.diperbarui_pada) state.liveSince = payload.diperbarui_pada;
    if (payload.toko_buka !== undefined) state.meta.toko_buka = payload.toko_buka;
    state.stockMap = {};
    state.catalog.forEach(function (p) { state.stockMap[p.id] = Number(p.stok); });
    if (changed) {
      App.reconcileCart(notify);
      App.views.renderCatalog();
      if (state.page === 'keranjang') App.views.renderCart();
      if (state.page === 'checkout') App.checkout.render();
    }
    return { changed: changed, ids: changedIds };
  };

  App.pollStock = async function (manual) {
    if (state.polling) return;
    if (document.hidden && !manual) return;
    state.polling = true;
    clearTimeout(state.liveTimer);
    try {
      const payload = await API.stokLive(state.liveSince);
      App.applyStockPayload(payload, true);
      state.liveFailures = 0;
      App.setConn('online');
      if (manual) U.toast('Stok sudah diperbarui.', 'success');
      App.scheduleStockPoll(CFG.POLL_STOCK_INTERVAL);
    } catch (err) {
      state.liveFailures++;
      App.setConn(state.liveFailures > 1 ? 'offline' : 'stale');
      const delay = Math.min(
        CFG.POLL_STOCK_INTERVAL * Math.pow(2, Math.min(state.liveFailures, 4)),
        CFG.POLL_STOCK_INTERVAL_MAX
      );
      App.scheduleStockPoll(delay);
      if (manual) {
        U.errorToast('Gagal memperbarui stok. Periksa koneksi internet.', function () { App.pollStock(true); });
      }
    } finally {
      state.polling = false;
    }
  };

  App.scheduleStockPoll = function (delay) {
    clearTimeout(state.liveTimer);
    if (document.hidden) return;
    state.liveTimer = setTimeout(function () { App.pollStock(false); }, delay || CFG.POLL_STOCK_INTERVAL);
  };

  App.stopStockPoll = function () {
    clearTimeout(state.liveTimer);
    state.liveTimer = null;
  };

  /* ----------------------------- Bootstrap -------------------------------- */
  App.refreshCatalog = async function (silent) {
    try {
      const data = await API.bootstrap();
      App.applyBootstrap(data);
      if (!silent) U.toast('Daftar barang sudah diperbarui.', 'success');
    } catch (err) {
      if (!silent) U.errorToast(err.message, function () { App.refreshCatalog(false); });
      else App.views.renderError(err.message);
    }
  };

  App.applyBootstrap = function (data) {
    state.catalog = (data.produk || []).slice();
    state.categories = (data.kategori || []).slice();
    state.promos = (data.promo || []).slice();
    state.promoProducts = (data.produk_promo || []).slice();
    state.zones = (data.zona || []).slice();
    state.voucherCatalog = (data.voucher_katalog || []).slice();
    state.kodePromoList = (data.kode_promo || []).slice();
    state.settings = R.mergeSettings(Object.assign({}, CFG.SETTINGS, data.pengaturan || {}));
    state.meta = data.meta || {};
    if (!state.meta.low_stock_threshold) state.meta.low_stock_threshold = state.settings.low_stock;
    if (!state.profile.kelurahan) state.profile.kelurahan = CFG.STORE.kelurahan;
    const today = new Date();
    const open = R.storeOpen(state.settings, today);
    const isOpen = state.meta.toko_buka === undefined ? open.buka : !!state.meta.toko_buka;
    const banner = App.$('storeClosedBanner');
    if (banner) {
      banner.classList.toggle('hidden', isOpen);
      const text = App.$('storeClosedText');
      if (text) text.textContent = state.meta.toko_pesan || open.pesan || 'Pesanan tetap bisa dibuat dan diproses saat toko buka.';
    }
    const pill = App.$('storeStatusPill');
    if (pill) {
      pill.textContent = isOpen ? 'Buka' : 'Tutup';
      pill.className = 'badge ' + (isOpen ? 'badge-emerald' : 'badge-rose') + ' ml-auto';
    }
    state.stockMap = {};
    state.catalog.forEach(function (p) {
      state.stockMap[p.id] = Number(p.stok || 0);
      if (!p.stok_status) {
        const meta = R.stockStatus(p.stok, state.settings.low_stock);
        p.stok_status = meta.label;
        p.stok_key = meta.key;
        p.stok_hint = R.stockHint(p.stok);
      }
    });
    state.pointsProgress = R.nextVoucherProgress(state.points, state.voucherCatalog);
    App.reconcileCart(false);
    App.views.renderAll();
    App.setupVillageOptions();
    App.setupHelpLinks();
  };

  App.setupVillageOptions = function () {
    const zones = state.zones.slice();
    const current = state.profile.kelurahan || CFG.STORE.kelurahan;
    const options = zones.map(function (z) {
      return '<option value="' + U.escape(z.kelurahan) + '">' + U.escape(z.kelurahan) +
        (z.kecamatan ? ' — ' + U.escape(z.kecamatan) : '') + '</option>';
    }).join('');
    ['coKelurahan', 'acKelurahan'].forEach(function (id) {
      const el = App.$(id);
      if (!el) return;
      const value = el.value || current;
      el.innerHTML = options || '<option value="' + U.escape(CFG.STORE.kelurahan) + '">' + U.escape(CFG.STORE.kelurahan) + '</option>';
      el.value = zones.some(function (z) { return z.kelurahan === value; }) ? value : (zones[0] ? zones[0].kelurahan : CFG.STORE.kelurahan);
    });
  };

  App.setupHelpLinks = function () {
    const helpText = 'Halo ' + CFG.STORE.nama + ', saya butuh bantuan belanja.';
    const link = R.whatsappLink(CFG.STORE.whatsapp, helpText);
    ['floatingWa', 'waHelpBtn'].forEach(function (id) {
      const el = App.$(id);
      if (el) el.href = link;
    });
    const maps = App.$('acMapsBtn');
    if (maps) maps.href = CFG.STORE.maps;
    const address = App.$('acStoreAddress');
    if (address) address.textContent = CFG.STORE.alamat;
    const hours = App.$('acStoreHours');
    if (hours) hours.textContent = CFG.STORE.jam_buka;
    const demoText = App.$('demoModeText');
    if (demoText) {
      demoText.textContent = CFG.DEMO_MODE
        ? 'Mode demo: data disimpan di perangkat ini (localStorage).'
        : 'Mode live: data tersimpan di Google Sheets.';
    }
    const reset = App.$('btnResetDemo');
    if (reset) reset.classList.toggle('hidden', !CFG.DEMO_MODE);
  };

  App.init = function () {
    if (state.ready) return;
    state.ready = true;
    U.initFontScale();
    U.initUI();
    App.loadLocal();
    App.bindEvents();
    App.bindCheckoutEvents();
    App.go(App.pageFromHash(), { noScroll: true, hash: false });
    App.renderTourIfNeeded();
    App.bootstrap();
  };

  App.loadLocal = function () {
    const storedProfile = U.storage.get(CFG.PROFILE_KEY, null) || {};
    state.profile = Object.assign(defaultProfile(), storedProfile);
    state.profile.telepon = U.normalizePhone(state.profile.telepon);
    const cart = U.storage.get(CFG.CART_KEY, []);
    state.cart = Array.isArray(cart) ? cart.filter(function (x) {
      return x && x.produk_id && Number(x.jumlah) > 0;
    }).map(function (x) {
      return { produk_id: String(x.produk_id), jumlah: Math.max(1, parseInt(x.jumlah, 10) || 1) };
    }) : [];
    const savedRequest = U.storage.get(CFG.REQUEST_KEY, null);
    if (savedRequest && savedRequest.id) state.checkout.requestId = savedRequest.id;
    App.updateCartBadge();
    App.syncFontButtons();
  };

  App.bootstrap = async function () {
    App.views.renderLoading();
    try {
      const data = await API.bootstrap();
      App.applyBootstrap(data);
      App.setConn('online');
      await App.loadProfile(false);
      App.go(App.pageFromHash(), { noScroll: true, hash: false });
      App.scheduleStockPoll(CFG.POLL_STOCK_INTERVAL);
      if (!CFG.DEMO_MODE) App.pollStock(false);
    } catch (err) {
      App.views.renderError(err.message);
      U.errorToast(err.message, function () { App.bootstrap(); });
    }
  };

  /* ------------------------------ Tour ------------------------------------ */
  const TOUR_STEPS = [
    {
      title: 'Cari barang dengan cepat',
      text: 'Ketik nama barang, contoh "beras" atau "minyak". Bisa juga ketik nama lain yang Anda biasa sebut.',
      icon: 'search'
    },
    {
      title: 'Masukkan ke keranjang',
      text: 'Tekan tombol + pada barang. Setelah selesai, buka Keranjang lalu tekan Lanjut ke Checkout.',
      icon: 'cart'
    },
    {
      title: 'Pesanan diproses toko',
      text: 'Pesanan bisa dipantau di menu Pesanan. Poin masuk setelah pesanan tiba di lokasi.',
      icon: 'receipt'
    }
  ];

  App.renderTourIfNeeded = function () {
    if (U.storage.get(CFG.TOUR_KEY, false)) return;
    setTimeout(function () { App.showTour(); }, 900);
  };

  App.showTour = function () {
    state.tourStep = 0;
    const root = App.$('tourRoot');
    if (!root) return;
    const render = function () {
      const step = TOUR_STEPS[state.tourStep];
      const last = state.tourStep === TOUR_STEPS.length - 1;
      root.innerHTML =
        '<div class="tour-overlay" role="dialog" aria-modal="true" aria-label="Panduan singkat">' +
          '<div class="tour-card">' +
            '<div class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">' + W.icon(step.icon, 'w-7 h-7') + '</div>' +
            '<p class="mt-4 text-xs font-extrabold uppercase tracking-wider text-brand-700">Langkah ' + (state.tourStep + 1) + ' dari ' + TOUR_STEPS.length + '</p>' +
            '<h2 class="mt-1 text-xl font-extrabold text-slate-900">' + U.escape(step.title) + '</h2>' +
            '<p class="mt-2 text-sm leading-relaxed text-slate-600">' + U.escape(step.text) + '</p>' +
            '<div class="mt-4 flex gap-1.5">' + TOUR_STEPS.map(function (_, i) {
              return '<span class="tour-step-dot' + (i === state.tourStep ? ' active' : '') + '"></span>';
            }).join('') + '</div>' +
            '<div class="mt-5 flex gap-2">' +
              '<button type="button" class="btn btn-ghost flex-1" data-tour-skip>Lewati</button>' +
              '<button type="button" class="btn btn-primary flex-1" data-tour-next>' + (last ? 'Mulai belanja' : 'Lanjut') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      const skip = root.querySelector('[data-tour-skip]');
      const next = root.querySelector('[data-tour-next]');
      if (skip) skip.addEventListener('click', function () { App.finishTour(); });
      if (next) next.addEventListener('click', function () {
        if (last) App.finishTour();
        else { state.tourStep++; render(); }
      });
    };
    render();
  };

  App.finishTour = function () {
    const root = App.$('tourRoot');
    if (root) root.innerHTML = '';
    U.storage.set(CFG.TOUR_KEY, true);
  };

  /* --------------------------- Modal stok --------------------------------- */
  App.openAlertModal = function (produkId) {
    const p = App.productById(produkId);
    const modal = App.$('alertModal');
    if (!modal || !p) return;
    const name = App.$('alertProdukNama');
    if (name) name.textContent = p.nama_produk;
    const id = App.$('alertProdukId');
    if (id) id.value = p.id;
    const nama = App.$('alertNama');
    if (nama) nama.value = state.profile.nama_lengkap || '';
    const telepon = App.$('alertTelepon');
    if (telepon) telepon.value = state.profile.telepon || '';
    U.openModal('alertModal');
  };

  App.subscribeAlert = async function (e) {
    e.preventDefault();
    const produkId = (App.$('alertProdukId') || {}).value;
    const nama = (App.$('alertNama') || {}).value || '';
    const telepon = (App.$('alertTelepon') || {}).value || '';
    if (!U.phoneOk(telepon)) {
      U.toast('Nomor WhatsApp belum valid. Contoh: 081234567890.', 'warning');
      return;
    }
    try {
      await API.subscribeAlert({ produk_id: produkId, nama: nama, telepon: telepon });
      App.saveProfileLocal({ nama_lengkap: nama, telepon: telepon });
      U.closeModal('alertModal');
      U.toast('Kami akan mengirim WhatsApp saat barang tersedia lagi.', 'success', 'Sudah dicatat');
      App.loadProfile(false);
    } catch (err) {
      U.errorToast(err.message, function () { App.subscribeAlert(e); });
    }
  };

  /* ---------------------------- Pelacakan --------------------------------- */
  App.trackOrder = async function (nota) {
    const code = String(nota || '').trim();
    if (!code) {
      U.toast('Masukkan nomor nota terlebih dahulu.', 'warning');
      return;
    }
    try {
      const res = await API.trackOrder(code);
      state.trackingOrder = res.order;
      App.views.renderTracking(res.order);
      U.scrollTop('smooth');
    } catch (err) {
      U.errorToast(err.message, function () { App.trackOrder(nota); });
    }
  };

  /* ---------------------------- Font -------------------------------------- */
  App.syncFontButtons = function () {
    const size = U.getFontScale();
    document.querySelectorAll('[data-font]').forEach(function (btn) {
      const active = Number(btn.getAttribute('data-font')) === size;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (btn.classList.contains('btn')) {
        btn.classList.toggle('btn-primary', active);
        btn.classList.toggle('btn-outline', !active);
      }
    });
  };

  App.cycleFont = function () {
    U.applyFontScale(U.nextFontScale());
    App.syncFontButtons();
    U.toast('Ukuran huruf: ' + U.fontScaleLabel(), 'info');
  };

  /* ----------------------------- Events ----------------------------------- */
  App.bindEvents = function () {
    document.addEventListener('click', function (e) {
      const pageBtn = e.target.closest('[data-page]');
      if (pageBtn && !e.target.closest('[data-ignore-page]')) {
        e.preventDefault();
        App.go(pageBtn.getAttribute('data-page'));
        return;
      }
      const fontBtn = e.target.closest('[data-font]');
      if (fontBtn) {
        U.applyFontScale(Number(fontBtn.getAttribute('data-font')));
        App.syncFontButtons();
        return;
      }
      const openProduct = e.target.closest('[data-open-product]');
      if (openProduct) {
        App.views.openProduct(openProduct.getAttribute('data-open-product'));
        return;
      }
      const addBtn = e.target.closest('[data-add-cart]');
      if (addBtn) {
        e.preventDefault();
        App.addToCart(addBtn.getAttribute('data-add-cart'), 1);
        return;
      }
      const buyDirectBtn = e.target.closest('[data-buy-direct]');
      if (buyDirectBtn) {
        e.preventDefault();
        App.buyDirect(buyDirectBtn.getAttribute('data-buy-direct'), 1);
        return;
      }
      const detailQty = e.target.closest('[data-detail-qty]');
      if (detailQty) {
        e.preventDefault();
        const delta = Number(detailQty.getAttribute('data-detail-qty'));
        const p = App.productById(state.cartDetail.id);
        if (!p) return;
        const max = Math.max(1, Number(p.stok || 1));
        state.cartDetail.jumlah = Math.min(max, Math.max(1, state.cartDetail.jumlah + delta));
        App.views.renderProductModal();
        return;
      }
      const detailAdd = e.target.closest('[data-detail-add]');
      if (detailAdd) {
        e.preventDefault();
        App.addToCart(state.cartDetail.id, state.cartDetail.jumlah);
        U.closeModal('productModal');
        return;
      }
      const detailBuy = e.target.closest('[data-detail-buy]');
      if (detailBuy) {
        e.preventDefault();
        App.buyDirect(state.cartDetail.id, state.cartDetail.jumlah);
        return;
      }
      const plus = e.target.closest('[data-cart-plus]');
      if (plus) { App.changeQty(plus.getAttribute('data-cart-plus'), 1); return; }
      const minus = e.target.closest('[data-cart-minus]');
      if (minus) { App.changeQty(minus.getAttribute('data-cart-minus'), -1); return; }
      const remove = e.target.closest('[data-cart-remove]');
      if (remove) { App.removeItem(remove.getAttribute('data-cart-remove')); return; }
      const alertBtn = e.target.closest('[data-alert-product]');
      if (alertBtn) {
        App.openAlertModal(alertBtn.getAttribute('data-alert-product'));
        return;
      }
      const redeem = e.target.closest('[data-redeem-voucher]');
      if (redeem) { App.redeemVoucher(redeem.getAttribute('data-redeem-voucher')); return; }
      const reorder = e.target.closest('[data-reorder-order]');
      if (reorder) { App.reorderOrder(reorder.getAttribute('data-reorder-order')); return; }
      const reorderRoutineBtn = e.target.closest('[data-reorder-routine]');
      if (reorderRoutineBtn) { App.reorderRoutine(reorderRoutineBtn.getAttribute('data-reorder-routine')); return; }
      const delRoutine = e.target.closest('[data-delete-routine]');
      if (delRoutine) { App.deleteRoutine(delRoutine.getAttribute('data-delete-routine')); return; }
      const trackBtn = e.target.closest('[data-track-nota]');
      if (trackBtn) {
        const nota = trackBtn.getAttribute('data-track-nota');
        App.go('pesanan');
        const input = App.$('trackNota');
        if (input) input.value = nota;
        App.trackOrder(nota);
        return;
      }
      const scrollTarget = e.target.closest('[data-scroll-target]');
      if (scrollTarget) {
        const el = App.$(scrollTarget.getAttribute('data-scroll-target'));
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    });

    const search = App.$('searchInput');
    if (search) {
      const run = U.debounce(function () {
        state.search = search.value;
        const clear = App.$('searchClear');
        if (clear) clear.classList.toggle('hidden', !search.value);
        App.views.renderCatalog();
      }, 160);
      search.addEventListener('input', run);
      search.addEventListener('search', run);
    }
    const clear = App.$('searchClear');
    if (clear) clear.addEventListener('click', function () {
      if (search) search.value = '';
      state.search = '';
      clear.classList.add('hidden');
      App.views.renderCatalog();
    });
    const resetSearch = App.$('resetSearchBtn');
    if (resetSearch) resetSearch.addEventListener('click', function () {
      if (search) search.value = '';
      state.search = '';
      state.category = 'semua';
      state.sort = 'populer';
      const sort = App.$('sortSelect');
      if (sort) sort.value = 'populer';
      App.views.renderCatalog();
    });
    const sort = App.$('sortSelect');
    if (sort) sort.addEventListener('change', function () {
      state.sort = sort.value;
      App.views.renderCatalog();
    });
    const clearCart = App.$('cartClearBtn');
    if (clearCart) clearCart.addEventListener('click', App.clearCart);
    const checkoutBtn = App.$('cartCheckoutBtn');
    if (checkoutBtn) checkoutBtn.addEventListener('click', App.startCheckout);
    const saveRoutine = App.$('cartSaveRoutineBtn');
    if (saveRoutine) saveRoutine.addEventListener('click', App.saveRoutineFromCart);
    const promoBtn = App.$('heroPromoBtn');
    if (promoBtn) promoBtn.addEventListener('click', function () { App.go('promo'); });
    const routineBtn = App.$('heroRoutineBtn');
    if (routineBtn) routineBtn.addEventListener('click', function () {
      App.go('akun');
      setTimeout(function () {
        const el = App.$('routineList');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
    });
    const promoRefresh = App.$('promoRefreshBtn');
    if (promoRefresh) promoRefresh.addEventListener('click', function () { App.refreshCatalog(false); });
    const orderRefresh = App.$('orderRefreshBtn');
    if (orderRefresh) orderRefresh.addEventListener('click', function () { App.loadProfile(true); });
    const tourBtn = App.$('btnTour');
    if (tourBtn) tourBtn.addEventListener('click', App.showTour);
    const resetDemo = App.$('btnResetDemo');
    if (resetDemo) resetDemo.addEventListener('click', async function () {
      const ok = await U.confirm({
        title: 'Kembalikan data contoh?',
        message: 'Semua perubahan demo (pesanan, stok, promo) akan dihapus dan diganti data awal.',
        confirmText: 'Ya, kembalikan',
        cancelText: 'Batal',
        danger: true,
        icon: 'refresh-cw'
      });
      if (!ok) return;
      try {
        API.resetDemo();
        U.storage.remove(CFG.CART_KEY);
        U.storage.remove(CFG.PROFILE_KEY);
        U.storage.remove(CFG.ORDERS_KEY);
        U.storage.remove(CFG.REQUEST_KEY);
        location.reload();
      } catch (err) {
        U.errorToast(err.message);
      }
    });

    const profileForm = App.$('profileForm');
    if (profileForm) profileForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const nama = (App.$('acNama') || {}).value || '';
      const telepon = (App.$('acTelepon') || {}).value || '';
      const alamat = (App.$('acAlamat') || {}).value || '';
      const kelurahan = (App.$('acKelurahan') || {}).value || CFG.STORE.kelurahan;
      if (!String(nama).trim()) {
        U.toast('Nama belum diisi.', 'warning');
        return;
      }
      if (!U.phoneOk(telepon)) {
        U.toast('Nomor WhatsApp belum valid. Contoh: 081234567890.', 'warning');
        return;
      }
      App.saveProfileLocal({
        nama_lengkap: String(nama).trim(),
        telepon: telepon,
        alamat: String(alamat).trim(),
        kelurahan: kelurahan,
        kecamatan: (state.zones.find(function (z) { return z.kelurahan === kelurahan; }) || {}).kecamatan || CFG.STORE.kecamatan
      });
      U.toast('Data Anda sudah disimpan di perangkat ini.', 'success');
      await App.loadProfile(false);
      App.views.renderProfile();
    });

    const trackForm = App.$('trackForm');
    if (trackForm) trackForm.addEventListener('submit', function (e) {
      e.preventDefault();
      App.trackOrder((App.$('trackNota') || {}).value);
    });

    const alertForm = App.$('alertForm');
    if (alertForm) alertForm.addEventListener('submit', App.subscribeAlert);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        App.stopStockPoll();
      } else {
        App.pollStock(false);
      }
    });

    window.addEventListener('online', function () { App.setConn('online'); App.pollStock(false); });
    window.addEventListener('offline', function () { App.setConn('offline'); });
    window.addEventListener('hashchange', function () {
      const page = App.pageFromHash();
      if (page !== state.page) App.go(page, { hash: false });
    });
  };

  W.App = App;
})(window.WGK = window.WGK || {});
