/* ==========================================================================
   Konsol Pemilik — Warung Grosir Bhakti Karya
   --------------------------------------------------------------------------
   Satu pengendali untuk seluruh tampilan pemilik:
   Hari Ini, Stok Live, Pesanan, Kasir, Inventori, Promo, Voucher, Bon,
   Pelanggan, Alert Stok, Pengaturan, Katalog, dan Stok & Log.

   Semua uang dan stok tetap dihitung ulang oleh server (mock atau Apps Script).
   ========================================================================== */
(function (W) {
  'use strict';

  const C = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const API = W.API;
  const $ = function (id) { return document.getElementById(id); };

  const VIEW_META = {
    'hari-ini': { title: 'Dashboard', subtitle: 'Ringkasan toko dan pekerjaan penting hari ini.' },
    'stok-live': { title: 'Stok Live', subtitle: 'Stok, barang masuk, dan barang keluar hari ini.' },
    'pesanan': { title: 'Pesanan', subtitle: 'Proses, batalkan, atau kembalikan pesanan pelanggan.' },
    'kasir': { title: 'Kasir', subtitle: 'Catat penjualan langsung di toko.' },
    'inventori': { title: 'Inventori', subtitle: 'Pantau stok dan catat mutasi barang.' },
    'promo': { title: 'Promo Produk', subtitle: 'Atur diskon produk dan diskon massal.' },
    'voucher': { title: 'Voucher & Kode Promo', subtitle: 'Katalog voucher poin dan kode promo checkout.' },
    'bon': { title: 'Bon Pelanggan', subtitle: 'Catat utang belanja dan pembayaran cicilan.' },
    'pelanggan': { title: 'Data Pelanggan', subtitle: 'Poin, tipe pelanggan, dan nilai belanja.' },
    'alert': { title: 'Alert Stok', subtitle: 'Pelanggan yang menunggu barang tersedia lagi.' },
    'pengaturan': { title: 'Pengaturan', subtitle: 'Ongkir, jam buka, poin, huruf, cadangan, ringkasan.' },
    'katalog': { title: 'Katalog Produk', subtitle: 'Tambah, ubah, atau hapus produk.' },
    'stoklog': { title: 'Stok & Log', subtitle: 'Ringkasan harian dan seluruh mutasi stok.' }
  };

  const state = {
    data: null,
    view: 'hari-ini',
    loggedIn: false,
    loading: false,
    live: null,
    liveTimer: null,
    liveFails: 0,
    offline: false,
    lastLiveAt: 0,
    voucherTab: 'katalog',
    dashRange: 'today',
    selectedOrders: {},
    filters: {
      orderSearch: '',
      orderStatus: 'all',
      orderPayment: 'all',
      orderFrom: '',
      orderTo: '',
      liveSearch: '',
      liveStatus: 'all',
      inventorySearch: '',
      inventoryStatus: 'all',
      catalogSearch: '',
      customerSearch: '',
      logSearch: '',
      logType: 'all'
    },
    kasir: {
      lines: [],
      requestId: '',
      busy: false,
      lastCustomer: null
    },
    lastSummary: null
  };

  const LOGIN_ATTEMPT_KEY = 'wgk_admin_login_attempts_v1';
  const LOGIN_MAX_ATTEMPTS = 5;
  const LOGIN_LOCK_MS = 30000;
  let loginLockTimer = null;

  /* ------------------------------ Umum ---------------------------------- */
  function h(value) { return U.escape(value); }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value == null ? '' : String(value);
  }

  function setHtml(id, value) {
    const el = $(id);
    if (el) {
      el.innerHTML = value == null ? '' : value;
      const table = el.closest('table.table-cards');
      if (table) labelTableRows(table);
    }
  }

  function labelTableRows(table) {
    const heads = Array.prototype.slice.call(table.querySelectorAll('thead th')).map(function (th) {
      return String(th.textContent || '').trim();
    });
    table.querySelectorAll('tbody tr').forEach(function (tr) {
      Array.prototype.slice.call(tr.children).forEach(function (cell, index) {
        if (cell.tagName !== 'TD') return;
        if (cell.hasAttribute('colspan')) return;
        if (!cell.getAttribute('data-label')) cell.setAttribute('data-label', heads[index] || '');
      });
    });
  }

  function show(id, yes) {
    const el = $(id);
    if (el) el.classList.toggle('hidden', !yes);
  }

  function money(value) { return U.rupiah(value); }

  function settings() {
    return R.mergeSettings(Object.assign({}, C.SETTINGS, (state.data && state.data.pengaturan) || {}));
  }

  function products() { return (state.data && state.data.produk) || []; }
  function orders() { return (state.data && state.data.pesanan) || []; }
  function categories() { return (state.data && state.data.kategori) || []; }
  function customers() { return (state.data && state.data.pelanggan) || []; }

  function productById(id) {
    return products().find(function (p) { return String(p.id) === String(id); }) || null;
  }

  function customerById(id) {
    return customers().find(function (c) { return String(c.id) === String(id); }) || null;
  }

  function customerByPhone(phone) {
    const target = U.normalizePhone(phone);
    if (target.replace(/\D/g, '').length < 6) return null;
    return customers().find(function (c) { return U.normalizePhone(c.telepon) === target; }) || null;
  }

  function categoryName(id) {
    const c = categories().find(function (x) { return String(x.id) === String(id); });
    return c ? c.nama_kategori : 'Lainnya';
  }

  function statusBadge(status) {
    const meta = U.statusMeta(status);
    return '<span class="' + meta.badge + '">' + h(meta.label) + '</span>';
  }

  function stockBadge(stok, low) {
    const st = R.stockStatus(stok, low || settings().low_stock);
    const cls = st.key === 'habis' ? 'badge-rose' : st.key === 'menipis' ? 'badge-amber' : 'badge-emerald';
    return '<span class="badge ' + cls + '">' + h(st.label) + '</span>';
  }

  function promoStatus(promo) {
    if (promo.aktif === false) return { label: 'Nonaktif', cls: 'badge-slate' };
    if (!R.isActiveWindow(promo.mulai, promo.selesai)) {
      if (promo.mulai && new Date(promo.mulai).getTime() > Date.now()) return { label: 'Belum mulai', cls: 'badge-sky' };
      return { label: 'Berakhir', cls: 'badge-rose' };
    }
    return { label: 'Berjalan', cls: 'badge-emerald' };
  }

  function paymentText(o) {
    const bank = o && o.bank_pilihan ? String(o.bank_pilihan).toUpperCase() : '';
    const wallet = o && o.ewallet_pilihan ? String(o.ewallet_pilihan).toUpperCase() : '';
    if (bank) return U.paymentLabel('transfer_' + bank);
    if (wallet) return U.paymentLabel('ewallet_' + wallet);
    return U.paymentLabel((o && (o.metode_asal || o.metode_bayar)) || 'qris');
  }

  function emptyRow(colspan, text) {
    return '<tr><td colspan="' + colspan + '" class="text-center text-slate-500 py-8">' + h(text) + '</td></tr>';
  }

  function statCard(label, value, note, tone) {
    return '<div class="admin-stat">' +
      '<p class="text-sm font-bold text-slate-500">' + h(label) + '</p>' +
      '<p class="font-display text-2xl font-extrabold ' + (tone || 'text-brand-950') + ' mt-1">' + h(value) + '</p>' +
      (note ? '<p class="text-xs text-slate-500 mt-1">' + h(note) + '</p>' : '') +
      '</div>';
  }

  function todayKey() { return U.localDateKey(new Date()); }

  function liveRows() {
    if (state.live && state.live.produk) {
      return state.live.produk.map(function (r) {
        return {
          id: r.id,
          nama: r.nama_produk || r.nama || 'Produk',
          satuan: r.satuan || 'pcs',
          awal: Number(r.stok_awal_hari || 0),
          masuk: Number(r.masuk_hari || 0),
          keluar: Number(r.keluar_hari || 0),
          sisa: Number(r.sisa || 0),
          status: r.status,
          stok_key: r.stok_key,
          updated_at: r.updated_at || ''
        };
      });
    }
    return products().map(function (p) {
      return {
        id: p.id,
        nama: p.nama_produk,
        satuan: p.satuan || 'pcs',
        awal: Number(p.stok || 0),
        masuk: 0,
        keluar: 0,
        sisa: Number(p.stok || 0),
        status: R.stockStatus(p.stok, settings().low_stock).label,
        stok_key: R.stockStatus(p.stok, settings().low_stock).key,
        updated_at: p.updated_at || ''
      };
    });
  }

  function summaryCounts(rows) {
    const low = settings().low_stock;
    let units = 0;
    let lowCount = 0;
    let out = 0;
    rows.forEach(function (r) {
      units += r.sisa;
      if (r.sisa <= 0) out++;
      else if (r.sisa <= low) lowCount++;
    });
    return { sku: rows.length, units: units, low: lowCount, out: out };
  }

  function setLoading(btn, loading, label) {
    U.setLoading(btn, loading, label || 'Memuat...');
  }

  /* ---------------------------- Pesan galat ------------------------------ */
  function reportError(err, retry, title) {
    const message = (err && err.message) || 'Terjadi gangguan. Silakan coba lagi.';
    U.errorToast(message, retry, title);
  }

  function markOffline(message) {
    state.offline = true;
    show('offlineBanner', true);
    setText('offlineBannerText', message || 'Koneksi terputus. Data yang tampil mungkin sudah lama.');
    setText('adminSyncLabel', 'Koneksi terputus');
    const dot = $('adminSyncDot');
    if (dot) dot.style.background = '#f43f5e';
    setText('livePollState', 'Menunggu koneksi');
    const liveBadge = $('livePollState');
    if (liveBadge) {
      liveBadge.className = 'badge badge-rose';
    }
  }

  function markOnline() {
    state.offline = false;
    show('offlineBanner', false);
    setText('adminSyncLabel', 'Tersinkron ' + U.formatTime(new Date()));
    const dot = $('adminSyncDot');
    if (dot) dot.style.background = '#10b981';
    const badge = $('livePollState');
    if (badge && state.view === 'stok-live') {
      badge.className = 'badge badge-emerald';
      setText('livePollState', 'Otomatis ' + Math.round(C.POLL_STOCK_INTERVAL / 1000) + ' detik');
    }
  }

  /* ------------------------------- Auth --------------------------------- */
  function hasSession() {
    return U.session.get(C.SESSION_ADMIN_KEY, false) === true;
  }

  function setLoginError(message) {
    const text = $('loginErrorText');
    if (text) text.textContent = message;
    const input = $('adminPin');
    if (input) input.setAttribute('aria-invalid', 'true');
    show('loginError', true);
  }

  function clearLoginError() {
    show('loginError', false);
    const input = $('adminPin');
    if (input) input.setAttribute('aria-invalid', 'false');
  }

  function loginLockState() {
    const st = U.session.get(LOGIN_ATTEMPT_KEY, null) || {};
    return {
      attempts: Math.max(0, Number(st.attempts) || 0),
      until: Math.max(0, Number(st.until) || 0)
    };
  }

  function saveLoginLock(attempts, until) {
    U.session.set(LOGIN_ATTEMPT_KEY, { attempts: attempts, until: until || 0 });
  }

  function syncLoginLock() {
    const st = loginLockState();
    const remaining = Math.ceil((st.until - Date.now()) / 1000);
    const form = $('loginForm');
    const btn = form ? form.querySelector('[type="submit"]') : null;
    if (remaining > 0) {
      if (btn) btn.disabled = true;
      setLoginError('Terlalu banyak percobaan. Coba lagi dalam ' + remaining + ' detik.');
      if (!loginLockTimer) loginLockTimer = setInterval(syncLoginLock, 1000);
      return true;
    }
    if (btn) btn.disabled = false;
    if (loginLockTimer) {
      clearInterval(loginLockTimer);
      loginLockTimer = null;
    }
    if (st.until) {
      saveLoginLock(0, 0);
      clearLoginError();
    }
    return false;
  }

  function showLogin() {
    state.loggedIn = false;
    show('loginScreen', true);
    show('adminApp', false);
    stopLivePolling();
    syncLoginLock();
  }

  function showApp() {
    state.loggedIn = true;
    show('loginScreen', false);
    show('adminApp', true);
    W.hydrateIcons(document);
    switchView(state.view);
    loadData();
  }

  function handleLogin(e) {
    e.preventDefault();
    if (syncLoginLock()) return;
    const input = $('adminPin');
    const pin = input ? input.value.trim() : '';
    clearLoginError();
    if (pin !== String(C.ADMIN_PIN)) {
      const st = loginLockState();
      let attempts = st.attempts + 1;
      let until = 0;
      if (attempts >= LOGIN_MAX_ATTEMPTS) {
        attempts = 0;
        until = Date.now() + LOGIN_LOCK_MS;
      }
      saveLoginLock(attempts, until);
      if (until) {
        syncLoginLock();
      } else {
        setLoginError('PIN salah. Sisa ' + (LOGIN_MAX_ATTEMPTS - attempts) + ' percobaan sebelum jeda.');
      }
      if (input) { input.value = ''; input.focus(); }
      return;
    }
    saveLoginLock(0, 0);
    if (loginLockTimer) {
      clearInterval(loginLockTimer);
      loginLockTimer = null;
    }
    U.session.set(C.SESSION_ADMIN_KEY, true);
    if (input) input.value = '';
    showApp();
  }

  function logout() {
    U.session.remove(C.SESSION_ADMIN_KEY);
    U.session.remove(LOGIN_ATTEMPT_KEY);
    showLogin();
    U.toast('Anda sudah keluar dari konsol.', 'info');
  }

  /* ---------------------------- Muat data ------------------------------- */
  async function loadData(opts) {
    const o = opts || {};
    if (state.loading) return;
    state.loading = true;
    setText('adminSyncLabel', 'Memuat data...');
    show('adminLoadError', false);
    show('adminBusyBar', true);
    try {
      const data = await API.adminData();
      state.data = data;
      if (!state.live && !o.skipLive) {
        try {
          state.live = await API.stokLive();
          state.lastLiveAt = Date.now();
        } catch (e) { /* stok live punya alur galat sendiri */ }
      }
      markOnline();
      renderHeader();
      renderBadges();
      renderCurrentView();
      if (o.toast) U.toast('Data terbaru sudah dimuat.', 'success');
    } catch (err) {
      setText('adminSyncLabel', 'Gagal memuat');
      show('adminLoadError', true);
      setText('adminLoadErrorText', (err && err.message) || 'Periksa koneksi dan konfigurasi API.');
      markOffline('Data gagal dimuat. Periksa koneksi lalu coba lagi.');
      reportError(err, function () { loadData(); }, 'Data gagal dimuat');
    } finally {
      state.loading = false;
      show('adminBusyBar', false);
    }
  }

  async function refreshAll() {
    const btn = $('refreshDataBtn');
    setLoading(btn, true, 'Memuat...');
    state.live = null;
    try {
      await loadData({ toast: true, skipLive: true });
      await loadLive(false);
    } finally {
      setLoading(btn, false);
    }
  }

  /* ----------------------------- Header --------------------------------- */
  function renderHeader() {
    const meta = VIEW_META[state.view] || VIEW_META['hari-ini'];
    setText('adminPageTitle', meta.title);
    setText('adminPageSubtitle', meta.subtitle);

    const demo = !!C.DEMO_MODE;
    setText('adminModeBadge', demo ? 'DEMO' : 'LIVE');
    const modeBadge = $('adminModeBadge');
    if (modeBadge) modeBadge.className = 'mode-badge badge ' + (demo ? 'badge-amber' : 'badge-emerald');
    setText('sidebarModeLabel', demo ? 'Mode Demo' : 'Mode Live');
    setText('sidebarModeHint', demo
      ? 'Data demo disimpan di browser ini.'
      : 'Terhubung ke Google Apps Script.');
    setText('settingsModeBadge', demo ? 'Demo' : 'Live');
    show('demoPinInfo', demo);
    show('resetDemoBtn', demo);
    const sideDot = $('sidebarModeDot');
    if (sideDot) sideDot.style.background = demo ? '#f4a917' : '#10b981';

    renderOpenToggle();
    renderFontUI();
  }

  function renderOpenToggle() {
    const s = settings();
    const open = s.toko_buka !== false;
    setText('openToggleLabel', open ? 'Toko Buka' : 'Toko Tutup');
    const dot = $('openToggleDot');
    if (dot) {
      dot.style.background = open ? '#10b981' : '#f43f5e';
      dot.style.animation = open ? '' : 'none';
    }
  }

  function renderFontUI() {
    const size = U.getFontScale();
    setText('fontCycleLabel', size === 100 ? 'Huruf Biasa' : 'Huruf ' + size + '%');
    const wrap = $('fontOptions');
    if (!wrap) return;
    wrap.innerHTML = C.FONT_SIZES.map(function (n) {
      const active = n === size;
      return '<button type="button" data-act="font-set" data-size="' + n + '" class="btn ' +
        (active ? 'btn-primary' : 'btn-outline') + ' flex-col !min-h-[4rem]">' +
        '<span class="text-base font-extrabold">' + n + '%</span>' +
        '<span class="text-xs font-semibold">' + (n === 100 ? 'Biasa' : n === 125 ? 'Besar' : 'Sangat besar') + '</span>' +
        '</button>';
    }).join('');
  }

  function renderBadges() {
    if (!state.data) return;
    const dash = state.data.dashboard || {};
    const need = Number(dash.perlu_diproses || 0);
    const low = Number(dash.stok_kritis || 0);
    const wait = (state.data.stok_alert || []).filter(function (a) { return a.status === 'menunggu'; }).length;
    setBadge('sideOrderBadge', need);
    setBadge('mobileOrderBadge', need);
    setBadge('sideLiveBadge', low);
    setBadge('sideAlertBadge', wait);
  }

  function setBadge(id, count) {
    const el = $(id);
    if (!el) return;
    el.textContent = String(count);
    el.classList.toggle('hidden', !count);
  }

  function switchView(view) {
    const next = VIEW_META[view] ? view : 'hari-ini';
    state.view = next;
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#' + next);
    }
    document.querySelectorAll('.view-section').forEach(function (sec) {
      sec.classList.toggle('hidden', sec.id !== 'view-' + next);
    });
    document.querySelectorAll('.sidebar-link[data-view]').forEach(function (btn) {
      const active = btn.getAttribute('data-view') === next;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    document.querySelectorAll('.mobile-nav-link[data-view]').forEach(function (btn) {
      const active = btn.getAttribute('data-view') === next;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    const moreBtn = $('mobileMoreBtn');
    if (moreBtn) {
      const isMore = ['hari-ini', 'pesanan', 'kasir', 'stok-live'].indexOf(next) === -1;
      moreBtn.classList.toggle('active', isMore);
      if (isMore) moreBtn.setAttribute('aria-current', 'page');
      else moreBtn.removeAttribute('aria-current');
    }
    renderHeader();
    renderCurrentView();
    closeSidebar();
    U.scrollTop('smooth');
    if (next === 'stok-live' && state.loggedIn) {
      loadLive(false).then(scheduleLive);
    } else if (next === 'stoklog' && state.loggedIn && !state.live) {
      loadLive(true).then(function () { renderStoklog(); });
    } else {
      scheduleLive();
    }
  }

  function renderCurrentView() {
    if (!state.data) return;
    const render = {
      'hari-ini': renderToday,
      'stok-live': renderLive,
      'pesanan': renderOrders,
      'kasir': renderKasir,
      'inventori': renderInventory,
      'promo': renderPromo,
      'voucher': renderVoucher,
      'bon': renderBon,
      'pelanggan': renderCustomers,
      'alert': renderAlerts,
      'pengaturan': renderSettings,
      'katalog': renderCatalog,
      'stoklog': renderStoklog
    }[state.view];
    if (render) {
      try { render(); } catch (err) { reportError(err, function () { renderCurrentView(); }); }
    }
  }

  function closeSidebar() {
    const bar = $('adminSidebar');
    const back = $('sidebarBackdrop');
    if (bar) bar.classList.add('-translate-x-full');
    if (back) back.classList.add('hidden');
  }

  function openSidebar() {
    const bar = $('adminSidebar');
    const back = $('sidebarBackdrop');
    if (bar) bar.classList.remove('-translate-x-full');
    if (back) back.classList.remove('hidden');
  }

  /* ----------------------------- Hari Ini ------------------------------- */
  function dashDays() {
    return state.dashRange === '7' ? 7 : state.dashRange === '30' ? 30 : 1;
  }

  function dashRangeStart(days) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - Math.max(0, days - 1));
    return start;
  }

  function dashPeriodOrders(days) {
    if (days <= 1) return null;
    const start = dashRangeStart(days).getTime();
    return orders().filter(function (o) {
      return !R.isCancelStatus(o.status) && new Date(o.tanggal).getTime() >= start;
    });
  }

  function renderDashRangeUI() {
    document.querySelectorAll('[data-dash-range]').forEach(function (btn) {
      const active = btn.getAttribute('data-dash-range') === state.dashRange;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function renderToday() {
    const dash = state.data.dashboard || {};
    const days = dashDays();
    const period = dashPeriodOrders(days);
    const omset = period
      ? period.reduce(function (sum, o) { return sum + Number(o.total_bayar || 0); }, 0)
      : Number(dash.omset_hari_ini || 0);
    const count = period ? period.length : Number(dash.pesanan_hari_ini || 0);
    const badge = days === 1 ? 'Hari ini' : days + ' hari';
    const label = days === 1 ? 'hari ini' : days + ' hari';
    setText('todayGreeting', U.greeting() + ', Pemilik.');
    setText('todayDate', U.todayLong());
    setText('metricOmsetLabel', 'Omset ' + label);
    setText('metricOrdersLabel', 'Pesanan ' + label);
    setText('metricOmsetBadge', badge);
    setText('metricOrdersBadge', badge);
    setText('metricOmset', money(omset));
    setText('metricOmsetSub', period ? count + ' pesanan dalam ' + days + ' hari' : count + ' pesanan tercatat');
    setText('metricOrders', String(count));
    setText('metricOrdersSub', String(dash.perlu_diproses || 0) + ' perlu diproses');
    setText('metricProcess', String(dash.perlu_diproses || 0));
    setText('metricProcessSub', 'Diterima & dikemas');
    setText('metricLow', String(dash.stok_kritis || 0));
    setText('metricLowSub', (dash.stok_habis || 0) + ' produk habis');
    renderDashRangeUI();

    renderTodayStock();
    renderRecentOrders();
    renderAlertNote();
  }

  function renderTodayStock() {
    const rows = liveRows();
    const low = settings().low_stock;
    const sum = summaryCounts(rows);
    setText('todayStockMeta', (state.live
      ? 'Diperbarui ' + U.formatTime(state.live.diperbarui_pada || Date.now())
      : 'Data stok tersimpan') + ' • ' + sum.sku + ' produk');
    setHtml('todayStockSummary',
      statCard('SKU', String(sum.sku), 'produk aktif') +
      statCard('Unit', U.number(sum.units), 'total stok') +
      statCard('Kritis', String(sum.low), '≤ ' + low) +
      statCard('Habis', String(sum.out), 'perlu restok'));
    const lowRows = rows.slice().sort(function (a, b) { return a.sisa - b.sisa; }).slice(0, 5);
    setHtml('todayStockList', lowRows.map(function (r) {
      return '<div class="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">' +
        '<div class="min-w-0 flex-1"><p class="font-bold text-brand-950 truncate">' + h(r.nama) + '</p>' +
        '<p class="text-xs text-slate-500 mt-0.5">Sisa ' + U.number(r.sisa) + ' ' + h(r.satuan) + '</p></div>' +
        stockBadge(r.sisa, low) +
        '<button type="button" class="btn btn-outline btn-sm" data-act="mutation-product" data-id="' + h(r.id) + '">' +
        W.icon('plus', 'w-4 h-4') + ' Stok</button>' +
        '</div>';
    }).join('') || '<p class="text-sm text-slate-500">Belum ada produk.</p>');
  }

  function renderRecentOrders() {
    const list = orders().slice(0, 4);
    setHtml('todayRecentOrders', list.map(function (o) {
      return '<button type="button" class="w-full text-left rounded-xl border border-slate-100 p-3 hover:border-brand-200 transition" data-act="order-detail" data-id="' + h(o.nota_id) + '">' +
        '<div class="flex items-center gap-2"><p class="font-extrabold text-brand-950 truncate flex-1">' + h(o.nota_id) + '</p>' +
        statusBadge(o.status) + '</div>' +
        '<p class="text-xs text-slate-500 mt-1">' + h(o.nama_lengkap) + ' • ' + money(o.total_bayar) + '</p>' +
        '</button>';
    }).join('') || '<p class="text-sm text-slate-500">Belum ada pesanan masuk.</p>');
  }

  function renderAlertNote() {
    const waiting = (state.data.stok_alert || []).filter(function (a) { return a.status === 'menunggu'; });
    if (!waiting.length) {
      setHtml('todayAlertNote', '<div class="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm font-semibold text-emerald-800">Tidak ada pelanggan menunggu stok.</div>');
      return;
    }
    setHtml('todayAlertNote', '<button type="button" class="w-full text-left rounded-xl bg-amber-50 border border-amber-100 p-3" data-view="alert">' +
      '<p class="text-sm font-extrabold text-amber-900">' + waiting.length + ' pelanggan menunggu stok</p>' +
      '<p class="text-xs text-amber-800 mt-1 truncate">' + h(waiting.slice(0, 3).map(function (a) { return a.nama; }).join(', ')) +
      (waiting.length > 3 ? ' dan lainnya' : '') + '</p></button>');
  }

  /* ---------------------------- Stok Live ------------------------------- */
  async function loadLive(silent) {
    if (!state.loggedIn) return;
    try {
      const live = await API.stokLive(state.live ? state.live.versi : undefined);
      const firstLoad = !state.live;
      state.live = live;
      state.liveFails = 0;
      state.lastLiveAt = Date.now();
      markOnline();
      if (state.view === 'stok-live') renderLive();
      if (state.view === 'hari-ini' || firstLoad) renderTodayStock();
      if (state.view === 'stoklog') renderStoklog();
    } catch (err) {
      state.liveFails++;
      const wait = Math.min(C.POLL_STOCK_INTERVAL * Math.pow(2, state.liveFails), C.POLL_STOCK_INTERVAL_MAX);
      markOffline('Stok live belum bisa diperbarui. Mencoba lagi dalam ' + Math.round(wait / 1000) + ' detik.');
      if (!silent) reportError(err, function () { loadLive(false); }, 'Stok live gagal dimuat');
    }
  }

  function scheduleLive() {
    stopLivePolling();
    if (!state.loggedIn || document.hidden) return;
    if (state.view !== 'stok-live' && state.view !== 'hari-ini') return;
    const base = C.POLL_STOCK_INTERVAL || 7000;
    const wait = state.liveFails
      ? Math.min(base * Math.pow(2, state.liveFails), C.POLL_STOCK_INTERVAL_MAX || 60000)
      : base;
    state.liveTimer = setTimeout(async function () {
      await loadLive(true);
      scheduleLive();
    }, wait);
    const badge = $('livePollState');
    if (badge && state.view === 'stok-live') {
      badge.className = 'badge ' + (state.offline ? 'badge-rose' : 'badge-emerald');
      setText('livePollState', state.offline
        ? 'Coba lagi ' + Math.round(wait / 1000) + ' detik'
        : 'Otomatis ' + Math.round(base / 1000) + ' detik');
    }
  }

  function stopLivePolling() {
    if (state.liveTimer) clearTimeout(state.liveTimer);
    state.liveTimer = null;
  }

  function filteredLiveRows() {
    const f = state.filters;
    const q = R.normalizeText(f.liveSearch);
    const low = settings().low_stock;
    return liveRows().filter(function (r) {
      if (q && R.normalizeText(r.nama + ' ' + r.id).indexOf(q) === -1) return false;
      if (f.liveStatus === 'low') return r.sisa > 0 && r.sisa <= low;
      if (f.liveStatus === 'out') return r.sisa <= 0;
      if (f.liveStatus === 'safe') return r.sisa > low;
      return true;
    });
  }

  function renderLive() {
    const rows = liveRows();
    const sum = summaryCounts(rows);
    setText('liveTotalSku', String(sum.sku));
    setText('liveTotalUnits', U.number(sum.units));
    setText('liveLow', String(sum.low));
    setText('liveOut', String(sum.out));
    setText('liveUpdatedLabel', state.lastLiveAt
      ? 'Diperbarui ' + U.formatTime(state.lastLiveAt) + ' • ' + sum.sku + ' produk'
      : 'Mengambil data stok...');
    setText('liveVersionLabel', state.live
      ? 'Versi stok ' + (state.live.versi || '-') + ' • ' + U.formatDate(state.live.tanggal || new Date())
      : '');
    const badge = $('livePollState');
    if (badge) {
      badge.className = 'badge ' + (state.offline ? 'badge-rose' : 'badge-emerald');
      setText('livePollState', state.offline
        ? 'Menunggu koneksi'
        : 'Otomatis ' + Math.round((C.POLL_STOCK_INTERVAL || 7000) / 1000) + ' detik');
    }

    const low = settings().low_stock;
    const list = filteredLiveRows();
    setHtml('liveTableBody', list.map(function (r) {
      const selisih = r.awal + r.masuk - r.keluar - r.sisa;
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(r.nama) + '</p><p class="text-xs text-slate-500">' + h(r.id) + '</p></td>' +
        '<td>' + U.number(r.awal) + '</td>' +
        '<td class="text-emerald-700 font-bold">+' + U.number(r.masuk) + '</td>' +
        '<td class="text-rose-700 font-bold">−' + U.number(r.keluar) + '</td>' +
        '<td class="font-extrabold">' + U.number(r.sisa) + '</td>' +
        '<td>' + stockBadge(r.sisa, low) + '</td>' +
        '<td>' + (selisih === 0
          ? '<span class="recon-ok">Cocok</span>'
          : '<span class="recon-bad">Selisih ' + U.number(selisih) + '</span>') + '</td>' +
        '<td class="text-right"><button type="button" class="btn btn-outline btn-sm" data-act="mutation-product" data-id="' + h(r.id) + '">' +
        W.icon('plus', 'w-4 h-4') + ' Stok</button></td>' +
        '</tr>';
    }).join('') || emptyRow(8, 'Tidak ada produk yang cocok.'));

    setHtml('liveCards', list.map(function (r) {
      const selisih = r.awal + r.masuk - r.keluar - r.sisa;
      const sisaCls = r.sisa <= 0 ? 'text-rose-600' : r.sisa <= low ? 'text-amber-600' : 'text-brand-950';
      return '<div class="card p-3">' +
        '<div class="flex items-start justify-between gap-2">' +
          '<div class="min-w-0"><p class="font-bold text-brand-950 truncate">' + h(r.nama) + '</p>' +
          '<p class="text-xs text-slate-500">' + h(r.id) + '</p></div>' +
          stockBadge(r.sisa, low) +
        '</div>' +
        '<div class="grid grid-cols-4 gap-2 mt-3 text-center">' +
          '<div><p class="text-[.65rem] font-bold uppercase tracking-wide text-slate-500">Awal</p><p class="font-extrabold">' + U.number(r.awal) + '</p></div>' +
          '<div><p class="text-[.65rem] font-bold uppercase tracking-wide text-slate-500">Masuk</p><p class="font-extrabold text-emerald-700">+' + U.number(r.masuk) + '</p></div>' +
          '<div><p class="text-[.65rem] font-bold uppercase tracking-wide text-slate-500">Keluar</p><p class="font-extrabold text-rose-700">−' + U.number(r.keluar) + '</p></div>' +
          '<div><p class="text-[.65rem] font-bold uppercase tracking-wide text-slate-500">Sisa</p><p class="font-extrabold ' + sisaCls + '">' + U.number(r.sisa) + '</p></div>' +
        '</div>' +
        '<div class="flex items-center justify-between gap-2 mt-3">' +
          '<span class="text-xs ' + (selisih ? 'recon-bad' : 'recon-ok') + '">' + (selisih ? 'Selisih ' + U.number(selisih) : 'Rekonsiliasi cocok') + '</span>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="mutation-product" data-id="' + h(r.id) + '">' + W.icon('plus', 'w-4 h-4') + ' Stok</button>' +
        '</div>' +
      '</div>';
    }).join('') || '<p class="card p-4 text-sm text-slate-500">Tidak ada produk yang cocok.</p>');

    const bad = rows.filter(function (r) { return r.awal + r.masuk - r.keluar - r.sisa !== 0; });
    const badgeRecon = $('liveReconcileBadge');
    if (badgeRecon) {
      badgeRecon.className = 'badge ' + (bad.length ? 'badge-rose' : 'badge-emerald');
      badgeRecon.textContent = bad.length ? bad.length + ' selisih' : '0 selisih';
    }
    setHtml('liveReconcileList', (bad.length ? bad : rows.slice(0, 6)).map(function (r) {
      const selisih = r.awal + r.masuk - r.keluar - r.sisa;
      return '<div class="flex items-center gap-3 rounded-xl border ' + (selisih ? 'border-rose-200 bg-rose-50' : 'border-slate-100 bg-slate-50/70') + ' p-3">' +
        '<div class="min-w-0 flex-1"><p class="font-bold text-brand-950 truncate">' + h(r.nama) + '</p>' +
        '<p class="text-xs text-slate-500 mt-0.5">' + U.number(r.awal) + ' + ' + U.number(r.masuk) + ' − ' + U.number(r.keluar) + ' = ' + U.number(r.sisa) + '</p></div>' +
        '<span class="' + (selisih ? 'recon-bad' : 'recon-ok') + '">' + (selisih ? 'Selisih ' + U.number(selisih) : 'Cocok') + '</span>' +
        '</div>';
    }).join('') || '<p class="text-sm text-slate-500">Belum ada data stok.</p>');

    const activity = (state.live && state.live.aktivitas) || [];
    setHtml('liveActivity', activity.slice(0, 8).map(function (a) {
      return '<div class="flex items-center gap-3 rounded-xl border border-slate-100 p-3">' +
        '<span class="w-9 h-9 rounded-xl grid place-items-center ' + (a.jenis === 'masuk' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600') + '">' +
        W.icon(a.jenis === 'masuk' ? 'arrow-down' : 'arrow-up', 'w-4 h-4') + '</span>' +
        '<div class="min-w-0 flex-1"><p class="text-sm font-bold text-brand-950 truncate">' + h(a.nama_produk) + '</p>' +
        '<p class="text-xs text-slate-500 truncate">' + h(a.keterangan || a.jenis) + ' • ' + U.timeAgo(a.tanggal) + '</p></div>' +
        '<span class="text-sm font-extrabold ' + (a.jenis === 'masuk' ? 'text-emerald-700' : 'text-rose-700') + '">' +
        (a.jenis === 'masuk' ? '+' : '−') + U.number(a.jumlah) + '</span></div>';
    }).join('') || '<p class="text-sm text-slate-500">Belum ada mutasi hari ini.</p>');
  }
  /* ----------------------------- Pesanan -------------------------------- */
  function isOrderPaid(o) {
    const status = String((o && o.pembayaran_status) || '').toLowerCase();
    return status.indexOf('dibayar') !== -1 && status.indexOf('belum') === -1 && status.indexOf('menunggu') === -1;
  }

  function filteredOrders() {
    const f = state.filters;
    const q = R.normalizeText(f.orderSearch);
    return orders().filter(function (o) {
      const when = new Date(o.tanggal);
      const day = isNaN(when.getTime()) ? '' : U.localDateKey(when);
      if (f.orderFrom && day && day < f.orderFrom) return false;
      if (f.orderTo && day && day > f.orderTo) return false;
      if (f.orderStatus === 'pending') {
        if (o.status !== 'Diterima' && o.status !== 'Dikemas') return false;
      } else if (f.orderStatus !== 'all' && o.status !== f.orderStatus) {
        return false;
      }
      if (f.orderPayment === 'paid' && !isOrderPaid(o)) return false;
      if (f.orderPayment === 'unpaid' && isOrderPaid(o)) return false;
      if (f.orderPayment === 'cod' && o.metode_bayar !== 'cod') return false;
      if (f.orderPayment === 'qris' && o.metode_bayar !== 'qris') return false;
      if (f.orderPayment === 'transfer' && o.metode_bayar !== 'transfer') return false;
      if (!q) return true;
      const hay = R.normalizeText([o.nota_id, o.nama_lengkap, o.telepon, o.alamat].join(' '));
      return hay.indexOf(q) !== -1;
    });
  }

  function nextStatus(status) {
    const idx = U.STATUSES.indexOf(status);
    if (idx === -1 || idx >= U.STATUSES.length - 1) return '';
    return U.STATUSES[idx + 1];
  }

  function selectedOrderList() {
    return orders().filter(function (o) { return !!state.selectedOrders[o.nota_id]; });
  }

  function pruneOrderSelection(list) {
    const allowed = {};
    (list || []).forEach(function (o) { allowed[o.nota_id] = true; });
    Object.keys(state.selectedOrders).forEach(function (id) {
      if (!allowed[id]) delete state.selectedOrders[id];
    });
  }

  function syncOrderSelectionUI() {
    const chosen = selectedOrderList();
    setText('orderSelectedLabel', chosen.length + ' dipilih');
    const selectable = filteredOrders().filter(function (o) { return !R.isCancelStatus(o.status); });
    const selectedVisible = selectable.filter(function (o) { return !!state.selectedOrders[o.nota_id]; });
    const master = $('orderSelectAll');
    if (master) {
      master.checked = selectable.length > 0 && selectedVisible.length === selectable.length;
      master.indeterminate = selectedVisible.length > 0 && selectedVisible.length < selectable.length;
    }
    const apply = $('orderBulkApply');
    if (apply) apply.disabled = chosen.length === 0;
    const pick = $('orderPickList');
    if (pick) pick.disabled = chosen.length === 0 && filteredOrders().length === 0;
    document.querySelectorAll('#ordersCards [data-order-select]').forEach(function (cb) {
      const card = cb.closest('.card');
      if (card) card.classList.toggle('border-brand-300', cb.checked);
    });
  }

  function resetOrderFilters() {
    state.filters.orderSearch = '';
    state.filters.orderStatus = 'all';
    state.filters.orderPayment = 'all';
    state.filters.orderFrom = '';
    state.filters.orderTo = '';
    state.selectedOrders = {};
    if ($('orderSearch')) $('orderSearch').value = '';
    if ($('orderStatusFilter')) $('orderStatusFilter').value = 'all';
    if ($('orderPaymentFilter')) $('orderPaymentFilter').value = 'all';
    if ($('orderDateFrom')) $('orderDateFrom').value = '';
    if ($('orderDateTo')) $('orderDateTo').value = '';
  }

  function orderActionButtons(o) {
    const next = nextStatus(o.status);
    const cancelled = R.isCancelStatus(o.status);
    return '<div class="flex flex-wrap justify-end gap-1.5">' +
      '<button type="button" class="btn btn-outline btn-sm" data-act="order-detail" data-id="' + h(o.nota_id) + '">Detail</button>' +
      (next ? '<button type="button" class="btn btn-primary btn-sm" data-act="order-next" data-id="' + h(o.nota_id) + '" data-status="' + h(next) + '">' + h(next) + '</button>' : '') +
      (!cancelled ? '<button type="button" class="btn btn-ghost btn-sm text-rose-600" data-act="order-cancel" data-id="' + h(o.nota_id) + '">Batal</button>' : '') +
      (!cancelled ? '<button type="button" class="btn btn-ghost btn-sm text-rose-600" data-act="order-return" data-id="' + h(o.nota_id) + '">Kembali</button>' : '') +
      '</div>';
  }

  function renderOrders() {
    const list = filteredOrders();
    pruneOrderSelection(list);
    setText('orderCountLabel', list.length + (list.length === orders().length ? '' : ' dari ' + orders().length) + ' pesanan');
    setHtml('ordersTableBody', list.map(function (o) {
      const checked = !!state.selectedOrders[o.nota_id];
      return '<tr>' +
        '<td><input type="checkbox" class="w-5 h-5" data-order-select data-id="' + h(o.nota_id) + '"' + (checked ? ' checked' : '') + ' aria-label="Pilih nota ' + h(o.nota_id) + '"></td>' +
        '<td><p class="font-extrabold text-brand-950">' + h(o.nota_id) + '</p><p class="text-xs text-slate-500">' + (o.sumber === 'kasir' ? 'Kasir' : 'Online') + '</p></td>' +
        '<td><p class="font-semibold">' + U.formatDate(o.tanggal) + '</p><p class="text-xs text-slate-500">' + U.formatTime(o.tanggal) + '</p></td>' +
        '<td><p class="font-bold text-brand-950">' + h(o.nama_lengkap) + '</p><p class="text-xs text-slate-500">' + h(o.telepon || '-') + '</p></td>' +
        '<td>' + U.number(o.item_count || 0) + ' item</td>' +
        '<td class="font-extrabold">' + money(o.total_bayar) + '</td>' +
        '<td><p class="text-sm font-semibold">' + h(paymentText(o)) + '</p><p class="text-xs text-slate-500">' + h(o.pembayaran_status || '-') + '</p></td>' +
        '<td>' + statusBadge(o.status) + '</td>' +
        '<td>' + orderActionButtons(o) + '</td>' +
        '</tr>';
    }).join('') || emptyRow(9, 'Tidak ada pesanan yang cocok.'));

    setHtml('ordersCards', list.map(function (o) {
      const checked = !!state.selectedOrders[o.nota_id];
      return '<div class="card p-3 ' + (checked ? 'border-brand-300' : '') + '">' +
        '<div class="flex items-start gap-3">' +
          '<input type="checkbox" class="w-5 h-5 mt-0.5" data-order-select data-id="' + h(o.nota_id) + '"' + (checked ? ' checked' : '') + ' aria-label="Pilih nota ' + h(o.nota_id) + '">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex flex-wrap items-center gap-2"><p class="font-extrabold text-brand-950">' + h(o.nota_id) + '</p>' + statusBadge(o.status) +
              '<span class="badge badge-slate">' + (o.sumber === 'kasir' ? 'Kasir' : 'Online') + '</span></div>' +
            '<p class="mt-1 font-bold text-brand-950">' + h(o.nama_lengkap) + '</p>' +
            '<p class="text-xs text-slate-500">' + h(o.telepon || '-') + ' • ' + U.formatDate(o.tanggal) + ' ' + U.formatTime(o.tanggal) + '</p>' +
            '<div class="flex flex-wrap items-center justify-between gap-2 mt-2">' +
              '<p class="font-extrabold">' + money(o.total_bayar) + '</p>' +
              '<p class="text-xs text-slate-500">' + U.number(o.item_count || 0) + ' item • ' + h(paymentText(o)) + '</p>' +
            '</div>' +
            '<p class="text-xs text-slate-500 mt-1">' + h(o.pembayaran_status || '-') + '</p>' +
            '<div class="mt-2">' + orderActionButtons(o) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join(''));

    syncOrderSelectionUI();
  }

  function selectAllVisibleOrders() {
    filteredOrders().forEach(function (o) {
      if (!R.isCancelStatus(o.status)) state.selectedOrders[o.nota_id] = true;
    });
    renderOrders();
  }

  function clearOrderSelection() {
    state.selectedOrders = {};
    renderOrders();
  }

  async function applyBulkOrderStatus(btn) {
    const target = ($('orderBulkStatus') && $('orderBulkStatus').value) || 'Dikemas';
    const chosen = selectedOrderList();
    if (!chosen.length) { U.errorToast('Centang pesanan terlebih dahulu.'); return; }
    const eligible = chosen.filter(function (o) {
      if (R.isCancelStatus(o.status)) return false;
      return nextStatus(o.status) === target;
    });
    if (!eligible.length) { U.errorToast('Tidak ada pesanan yang status berikutnya adalah ' + target + '.'); return; }
    const pointsNote = target === 'Tiba di Lokasi' ? ' Poin pelanggan akan diberikan setelah status tersimpan.' : '';
    const ok = await U.confirm({
      title: 'Ubah ' + eligible.length + ' pesanan?',
      message: eligible.map(function (o) { return o.nota_id; }).slice(0, 6).join(', ') +
        (eligible.length > 6 ? ' dan lainnya' : '') + ' akan ditandai "' + target + '".' + pointsNote,
      confirmText: 'Ya, terapkan',
      icon: target === 'Tiba di Lokasi' ? 'check-circle' : 'clipboard'
    });
    if (!ok) return;
    setLoading(btn, true, 'Memproses...');
    let done = 0;
    let firstError = '';
    for (let i = 0; i < eligible.length; i++) {
      try {
        await API.updateOrderStatus(eligible[i].nota_id, target);
        done++;
      } catch (err) {
        if (!firstError) firstError = (err && err.message) || 'Gagal';
      }
    }
    const failed = eligible.length - done;
    U.toast(done + ' pesanan diperbarui.' + (failed ? ' ' + failed + ' gagal: ' + firstError : ''),
      failed ? 'warning' : 'success', 'Aksi massal');
    state.selectedOrders = {};
    try {
      await loadData();
      await loadLive(true);
    } finally {
      setLoading(btn, false);
      syncOrderSelectionUI();
    }
  }

  function printPickList() {
    const selected = selectedOrderList();
    const source = selected.length ? selected : filteredOrders();
    const list = source.filter(function (o) { return !R.isCancelStatus(o.status); });
    if (!list.length) { U.errorToast('Tidak ada pesanan aktif untuk dicetak.'); return; }
    const win = window.open('', '_blank');
    if (!win) { U.errorToast('Popup diblokir. Izinkan popup untuk mencetak pick-list.'); return; }
    const blocks = list.map(function (o) {
      const items = (o.items || []).map(function (it) {
        return '<tr><td class="chk"><span class="box"></span></td><td>' + h(it.nama_produk) + '</td><td class="num">' + U.number(it.jumlah) + '</td></tr>';
      }).join('');
      return '<section class="order">' +
        '<h2>' + h(o.nota_id) + ' <span class="badge">' + h(o.status) + '</span></h2>' +
        '<p><strong>' + h(o.nama_lengkap) + '</strong> &bull; ' + h(o.telepon || '-') + '</p>' +
        '<p>' + h(U.deliveryLabel(o.metode_kirim)) + ' &bull; ' + h(o.alamat || 'Ambil di toko') + '</p>' +
        (o.catatan ? '<p class="note">Catatan: ' + h(o.catatan) + '</p>' : '') +
        '<table><thead><tr><th class="chk"></th><th>Barang</th><th class="num">Jumlah</th></tr></thead><tbody>' +
        (items || '<tr><td colspan="3">Tidak ada rincian barang.</td></tr>') + '</tbody></table>' +
        '</section>';
    }).join('');
    const html = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Pick-list</title>' +
      '<style>' +
      '@page{margin:12mm}' +
      'body{font-family:ui-sans-serif,system-ui,sans-serif;color:#15241f;margin:0}' +
      'h1{font-size:20px;margin:0 0 4px} .meta{font-size:12px;color:#556;margin:0 0 10px}' +
      '.order{border:1px solid #ccd3cf;border-radius:10px;padding:12px;margin:12px 0;page-break-inside:avoid}' +
      '.order h2{font-size:15px;margin:0 0 4px;display:flex;gap:8px;align-items:center}' +
      '.badge{font-size:10px;font-weight:700;background:#e8f5ee;color:#0b5940;padding:2px 7px;border-radius:999px}' +
      'p{margin:3px 0;font-size:12px}' +
      'table{width:100%;border-collapse:collapse;margin-top:8px}' +
      'th,td{border-bottom:1px solid #e5e7eb;padding:6px 4px;font-size:12px;text-align:left}' +
      'th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#556}' +
      '.num{text-align:right;width:70px} .chk{width:24px}' +
      '.box{display:inline-block;width:13px;height:13px;border:1px solid #333;border-radius:3px}' +
      '.note{background:#fff7e6;padding:6px;border-radius:6px}' +
      '</style></head><body>' +
      '<h1>Pick-list ' + h(C.STORE.nama) + '</h1>' +
      '<p class="meta">Dicetak ' + h(U.formatDateTime(new Date())) + ' &bull; ' + list.length + ' pesanan</p>' +
      blocks + '</body></html>';
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(function () { try { win.print(); } catch (e) { /* biarkan pemilik mencetak manual */ } }, 400);
  }

  function handleDash(action) {
    if (action === 'low-stock') {
      state.filters.liveStatus = 'low';
      if ($('liveStatusFilter')) $('liveStatusFilter').value = 'low';
      switchView('stok-live');
      return;
    }
    resetOrderFilters();
    if (action === 'pending') {
      state.filters.orderStatus = 'pending';
      if ($('orderStatusFilter')) $('orderStatusFilter').value = 'pending';
    }
    switchView('pesanan');
    renderOrders();
  }

  function openOrderDetail(nota) {
    const o = orders().find(function (x) { return String(x.nota_id) === String(nota); });
    if (!o) { U.errorToast('Pesanan tidak ditemukan.'); return; }
    const items = (o.items || []).map(function (it) {
      return '<div class="flex items-start gap-3 rounded-xl border border-slate-100 p-3">' +
        '<div class="min-w-0 flex-1"><p class="font-bold text-brand-950">' + h(it.nama_produk) + '</p>' +
        '<p class="text-xs text-slate-500 mt-0.5">' + U.number(it.jumlah) + ' × ' + money(it.harga_satuan) + '</p></div>' +
        '<p class="font-extrabold text-brand-950">' + money(it.subtotal) + '</p></div>';
    }).join('');
    const timeline = (o.timeline || []).map(function (t) {
      return '<div class="flex items-start gap-2.5">' +
        '<span class="w-2.5 h-2.5 rounded-full mt-1.5 ' + (t.done ? 'bg-emerald-500' : 'bg-slate-300') + '"></span>' +
        '<div class="min-w-0 flex-1"><p class="text-sm font-bold ' + (t.done ? 'text-brand-950' : 'text-slate-400') + '">' + h(t.status) + '</p>' +
        '<p class="text-xs text-slate-500">' + (t.at ? U.formatDateTime(t.at) : 'Belum terjadi') + '</p></div></div>';
    }).join('');
    const body = '<div class="space-y-4">' +
      '<div class="flex items-center gap-3 p-3 bg-white border border-brand-100 rounded-xl shadow-sm">' +
        '<img src="img/Logo Bhaktikarya.jpeg" alt="Logo Bhakti Karya" class="w-12 h-12 rounded-xl object-contain bg-white border border-brand-100 p-0.5 shadow-sm flex-shrink-0">' +
        '<div><p class="font-display font-extrabold text-brand-950 leading-tight">Warung Grosir Bhakti Karya</p><p class="text-xs text-slate-500">Cilangkap, Tapos, Kota Depok</p></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
        '<div class="rounded-xl bg-slate-50 p-3"><p class="text-xs font-bold text-slate-500 uppercase">Pelanggan</p>' +
        '<p class="font-extrabold text-brand-950 mt-1">' + h(o.nama_lengkap) + '</p>' +
        '<p class="text-sm text-slate-600">' + h(o.telepon || '-') + '</p>' +
        '<p class="text-sm text-slate-600 mt-1">' + h(o.alamat || '-') + '</p></div>' +
        '<div class="rounded-xl bg-slate-50 p-3"><p class="text-xs font-bold text-slate-500 uppercase">Pengiriman &amp; Pembayaran</p>' +
        '<p class="font-extrabold text-brand-950 mt-1">' + h(U.deliveryLabel(o.metode_kirim)) + '</p>' +
        '<p class="text-sm text-slate-600">' + h(paymentText(o)) + '</p>' +
        '<p class="text-sm text-slate-600 mt-1">Status: ' + statusBadge(o.status) + '</p>' +
        '<p class="text-sm text-slate-600 mt-1">Pembayaran: ' + h(o.pembayaran_status || '-') + '</p></div>' +
      '</div>' +
      '<div><p class="text-sm font-extrabold text-brand-950 mb-2">Barang</p><div class="space-y-2">' + (items || '<p class="text-sm text-slate-500">Tidak ada rincian barang.</p>') + '</div></div>' +
      '<div class="rounded-xl border border-slate-200 p-3 space-y-1.5 text-sm">' +
        '<div class="flex justify-between"><span class="text-slate-500">Subtotal</span><span class="font-semibold">' + money(o.subtotal) + '</span></div>' +
        (Number(o.diskon_promo) ? '<div class="flex justify-between"><span class="text-slate-500">Diskon promo</span><span class="font-semibold text-emerald-700">−' + money(o.diskon_promo) + '</span></div>' : '') +
        (Number(o.voucher_diskon) ? '<div class="flex justify-between"><span class="text-slate-500">Voucher ' + h(o.voucher_kode || '') + '</span><span class="font-semibold text-emerald-700">−' + money(o.voucher_diskon) + '</span></div>' : '') +
        (Number(o.diskon_kode) ? '<div class="flex justify-between"><span class="text-slate-500">Kode ' + h(o.kode_promo || '') + '</span><span class="font-semibold text-emerald-700">−' + money(o.diskon_kode) + '</span></div>' : '') +
        '<div class="flex justify-between"><span class="text-slate-500">' + (o.jarak_km ? 'Ongkos Kirim (Jarak ' + o.jarak_km + ' KM)' : 'Ongkir') + '</span><span class="font-semibold">' + (Number(o.ongkir) ? money(o.ongkir) : 'Gratis (Rp 0)') + '</span></div>' +
        '<div class="flex justify-between border-t border-slate-100 pt-2 mt-1"><span class="font-extrabold">Total</span><span class="font-extrabold text-brand-950">' + money(o.total_bayar) + '</span></div>' +
      '</div>' +
      '<div><p class="text-sm font-extrabold text-brand-950 mb-2">Perjalanan pesanan</p><div class="space-y-2.5">' + timeline + '</div></div>' +
      (o.catatan ? '<div class="rounded-xl bg-amber-50 border border-amber-100 p-3 text-sm text-amber-900">Catatan: ' + h(o.catatan) + '</div>' : '') +
      '</div>';
    openPanel({ title: 'Detail ' + o.nota_id, subtitle: 'Tanggal ' + U.formatDateTime(o.tanggal), body: body });
  }

  async function updateOrder(nota, status, btn) {
    if (status === 'Tiba di Lokasi') {
      const o = orders().find(function (x) { return String(x.nota_id) === String(nota); }) || {};
      const s = settings();
      const base = Math.max(0, Number(o.total_bayar || 0) - Number(o.ongkir || 0));
      const poin = R.pointsFor(base, s.poin_per_rupiah);
      const ok = await U.confirm({
        title: 'Tandai pesanan tiba?',
        message: 'Pesanan ' + nota + ' untuk ' + (o.nama_lengkap || 'pelanggan') + ' akan ditandai tiba di lokasi.' +
          (poin > 0 ? ' Sebanyak ' + U.number(poin) + ' poin akan diberikan ke pelanggan.' : ''),
        confirmText: 'Ya, tandai tiba',
        icon: 'check-circle'
      });
      if (!ok) return;
    }
    setLoading(btn, true, 'Memproses...');
    try {
      await API.updateOrderStatus(nota, status);
      U.toast('Status ' + nota + ' diubah menjadi ' + status + '.', 'success');
      await loadData();
      await loadLive(true);
    } catch (err) {
      reportError(err, function () { updateOrder(nota, status, btn); });
    } finally {
      setLoading(btn, false);
    }
  }

  async function cancelOrReturn(nota, mode, btn) {
    const isReturn = mode === 'return';
    const ok = await U.confirm({
      title: isReturn ? 'Kembalikan pesanan?' : 'Batalkan pesanan?',
      message: isReturn
        ? 'Pesanan ' + nota + ' akan dikembalikan. Stok, poin, dan voucher otomatis disesuaikan server.'
        : 'Pesanan ' + nota + ' akan dibatalkan. Stok, poin, dan voucher otomatis dikembalikan server.',
      confirmText: isReturn ? 'Ya, kembalikan' : 'Ya, batalkan',
      danger: true,
      icon: 'alert-triangle'
    });
    if (!ok) return;
    setLoading(btn, true, 'Memproses...');
    try {
      if (isReturn) await API.returnOrder(nota, 'Dikembalikan oleh pemilik');
      else await API.cancelOrder(nota, 'Dibatalkan oleh pemilik');
      U.toast(isReturn ? 'Pesanan dikembalikan dan stok disesuaikan.' : 'Pesanan dibatalkan dan stok dikembalikan.', 'success');
      await loadData();
      await loadLive(true);
    } catch (err) {
      reportError(err, function () { cancelOrReturn(nota, mode, btn); });
    } finally {
      setLoading(btn, false);
    }
  }

  /* ------------------------------- Kasir -------------------------------- */
  function renderKasir() {
    renderKasirProducts();
    renderKasirStockList();
    renderKasirLines();
    updateKasirPreview();
    syncKasirBank();
    const tel = $('kasirTelepon');
    if (tel) updateKasirCustomerHint(tel.value);
  }

  function syncKasirBank() {
    const metode = $('kasirMetode');
    const wrap = $('kasirBankWrap');
    if (!metode || !wrap) return;
    wrap.classList.toggle('hidden', metode.value !== 'transfer');
  }

  function renderKasirProducts() {
    const sel = $('kasirProduct');
    if (!sel) return;
    const current = sel.value;
    const list = products().filter(function (p) { return p.aktif !== false; });
    sel.innerHTML = list.map(function (p) {
      const out = Number(p.stok) <= 0;
      return '<option value="' + h(p.id) + '"' + (out ? ' disabled' : '') + '>' +
        h(p.nama_produk) + ' — ' + money(p.harga) + (out ? ' (habis)' : ' • sisa ' + p.stok) + '</option>';
    }).join('') || '<option value="">Belum ada produk</option>';
    if (current && list.some(function (p) { return p.id === current; })) sel.value = current;
    updateKasirStockNote();
  }

  function renderKasirStockList() {
    const low = settings().low_stock;
    const list = products().filter(function (p) { return p.aktif !== false; })
      .sort(function (a, b) { return Number(a.stok) - Number(b.stok); }).slice(0, 6);
    setHtml('kasirStockList', list.map(function (p) {
      return '<div class="flex items-center gap-2 rounded-xl border border-slate-100 p-2.5">' +
        '<div class="min-w-0 flex-1"><p class="text-sm font-bold text-brand-950 truncate">' + h(p.nama_produk) + '</p>' +
        '<p class="text-xs text-slate-500">Sisa ' + U.number(p.stok) + ' ' + h(p.satuan || 'pcs') + '</p></div>' +
        stockBadge(p.stok, low) +
        '<button type="button" class="btn btn-outline btn-sm" data-act="mutation-product" data-id="' + h(p.id) + '">' + W.icon('plus', 'w-4 h-4') + '</button>' +
        '</div>';
    }).join('') || '<p class="text-sm text-slate-500">Belum ada produk.</p>');
  }

  function kasirLineItems() {
    return state.kasir.lines.map(function (line) {
      const p = productById(line.produk_id);
      return p ? { produk: p, jumlah: line.jumlah } : null;
    }).filter(Boolean);
  }

  function renderKasirLines() {
    const items = kasirLineItems();
    show('kasirEmpty', items.length === 0);
    setHtml('kasirLines', items.map(function (it) {
      const p = it.produk;
      return '<div class="flex items-center gap-2 rounded-xl border border-slate-100 p-2.5">' +
        '<div class="min-w-0 flex-1"><p class="text-sm font-bold text-brand-950 truncate">' + h(p.nama_produk) + '</p>' +
        '<p class="text-xs text-slate-500">' + money(p.harga) + ' × ' + it.jumlah + '</p></div>' +
        '<div class="flex items-center gap-1">' +
        '<button type="button" class="btn btn-ghost btn-icon !min-h-[2.5rem] !min-w-[2.5rem]" data-act="kasir-dec" data-id="' + h(p.id) + '" aria-label="Kurangi">−</button>' +
        '<span class="w-8 text-center font-extrabold">' + it.jumlah + '</span>' +
        '<button type="button" class="btn btn-ghost btn-icon !min-h-[2.5rem] !min-w-[2.5rem]" data-act="kasir-inc" data-id="' + h(p.id) + '" aria-label="Tambah">+</button>' +
        '</div>' +
        '<button type="button" class="btn btn-ghost btn-icon text-rose-600 !min-h-[2.5rem]" data-act="kasir-remove" data-id="' + h(p.id) + '" aria-label="Hapus">' + W.icon('trash', 'w-4 h-4') + '</button>' +
        '</div>';
    }).join(''));
  }

  function updateKasirStockNote() {
    const sel = $('kasirProduct');
    const p = sel ? productById(sel.value) : null;
    const note = $('kasirStockNote');
    if (!note) return;
    if (!p) { note.textContent = ''; return; }
    note.textContent = 'Stok tersedia ' + p.stok + ' ' + (p.satuan || 'pcs') + ' • Harga ' + money(p.harga) + '.';
  }

  function updateKasirCustomerHint(phone) {
    const el = $('kasirCustomerHint');
    if (!el) return;
    const c = customerByPhone(phone);
    state.kasir.lastCustomer = c;
    if (!phone) {
      el.className = 'field-hint mt-2';
      el.textContent = 'Ketik nomor pelanggan lama untuk mengambil data dan poin. Tanpa nomor, transaksi dicatat sebagai pelanggan umum tanpa poin.';
      return;
    }
    if (c) {
      el.className = 'rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-900 mt-2';
      el.innerHTML = 'Pelanggan lama: <strong>' + h(c.nama_lengkap) + '</strong> • ' +
        (c.tipe === 'warung' ? 'Harga warung' : 'Harga umum') + ' • ' + U.number(c.poin || 0) + ' poin';
      const name = $('kasirNama');
      if (name && !name.value.trim()) name.value = c.nama_lengkap || '';
    } else {
      el.className = 'field-hint mt-2';
      el.textContent = 'Nomor baru. Pelanggan akan dibuat otomatis dan mendapat poin.';
    }
  }

  function updateKasirPreview() {
    const items = kasirLineItems();
    let subtotal = 0;
    let diskon = 0;
    const customer = state.kasir.lastCustomer;
    items.forEach(function (it) {
      const price = R.priceFor(it.produk, (state.data && state.data.promo) || [], customer, new Date());
      subtotal += price.harga_normal * it.jumlah;
      diskon += price.total_diskon * it.jumlah;
    });
    const total = Math.max(0, subtotal - diskon);
    const s = settings();
    setText('kasirSubtotal', money(subtotal));
    setText('kasirDiskon', diskon ? '−' + money(diskon) : money(0));
    setText('kasirTotal', money(total));
    setText('kasirPoin', U.number(R.pointsFor(total, s.poin_per_rupiah)) + ' poin');
    const btn = $('kasirSubmit');
    if (btn && !state.kasir.busy) btn.disabled = items.length === 0;
  }

  function kasirAdd() {
    const sel = $('kasirProduct');
    const qtyEl = $('kasirQty');
    const id = sel ? sel.value : '';
    const p = productById(id);
    if (!p) { U.errorToast('Pilih produk terlebih dahulu.'); return; }
    if (Number(p.stok) <= 0) { U.errorToast('Stok ' + p.nama_produk + ' sedang habis.'); return; }
    const qty = Math.max(1, parseInt(qtyEl && qtyEl.value, 10) || 1);
    const line = state.kasir.lines.find(function (x) { return String(x.produk_id) === String(id); });
    const next = (line ? line.jumlah : 0) + qty;
    if (next > Number(p.stok)) {
      U.errorToast('Stok ' + p.nama_produk + ' hanya ' + p.stok + ' ' + (p.satuan || 'pcs') + '.');
      return;
    }
    if (line) line.jumlah = next;
    else state.kasir.lines.push({ produk_id: id, jumlah: qty });
    if (qtyEl) qtyEl.value = '1';
    renderKasirLines();
    updateKasirPreview();
  }

  function kasirAdjust(id, delta) {
    const line = state.kasir.lines.find(function (x) { return String(x.produk_id) === String(id); });
    if (!line) return;
    const p = productById(id);
    const next = line.jumlah + delta;
    if (next <= 0) {
      state.kasir.lines = state.kasir.lines.filter(function (x) { return String(x.produk_id) !== String(id); });
    } else if (p && next > Number(p.stok)) {
      U.errorToast('Stok ' + p.nama_produk + ' hanya ' + p.stok + '.');
      return;
    } else {
      line.jumlah = next;
    }
    renderKasirLines();
    updateKasirPreview();
  }

  function resetKasir() {
    state.kasir.lines = [];
    state.kasir.requestId = '';
    state.kasir.busy = false;
    state.kasir.lastCustomer = null;
    ['kasirNama', 'kasirTelepon', 'kasirCatatan'].forEach(function (id) {
      const el = $(id);
      if (el) el.value = '';
    });
    const qty = $('kasirQty');
    if (qty) qty.value = '1';
    show('kasirResult', false);
    setHtml('kasirResult', '');
    updateKasirCustomerHint('');
    renderKasirLines();
    updateKasirPreview();
  }

  async function submitKasir(btn) {
    if (state.kasir.busy) return;
    let name = ($('kasirNama') && $('kasirNama').value.trim()) || '';
    const phone = ($('kasirTelepon') && $('kasirTelepon').value.trim()) || '';
    if (!name) {
      if (!phone) name = 'Pelanggan Umum';
      else { U.errorToast('Nama pembeli wajib diisi.'); return; }
    }
    if (!state.kasir.lines.length) { U.errorToast('Tambahkan barang terlebih dahulu.'); return; }
    state.kasir.busy = true;
    if (!state.kasir.requestId) state.kasir.requestId = U.uid('KASIR');
    const metode = ($('kasirMetode') && $('kasirMetode').value) || 'cod';
    const payload = {
      request_id: state.kasir.requestId,
      sumber: 'kasir',
      metode_kirim: 'ambil',
      metode_bayar: metode,
      bank_pilihan: metode === 'transfer' ? (($('kasirBank') && $('kasirBank').value) || 'BCA') : '',
      catatan: ($('kasirCatatan') && $('kasirCatatan').value) || '',
      store_nama: C.STORE.nama,
      pelanggan: {
        nama_lengkap: name,
        telepon: phone,
        alamat: 'Ambil di toko',
        kecamatan: C.STORE.kecamatan,
        kelurahan: C.STORE.kelurahan
      },
      items: state.kasir.lines.map(function (line) {
        return { produk_id: line.produk_id, jumlah: line.jumlah };
      })
    };
    setLoading(btn, true, 'Menyimpan...');
    if (btn) btn.disabled = true;
    try {
      const res = await API.kasirCheckout(payload);
      state.kasir.requestId = '';
      show('kasirResult', true);
      setHtml('kasirResult',
        '<div class="flex items-start gap-3"><span class="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 grid place-items-center flex-shrink-0">' +
        W.icon('check-circle', 'w-6 h-6') + '</span><div class="min-w-0 flex-1">' +
        '<p class="text-lg font-extrabold text-emerald-900">Pesanan tersimpan</p>' +
        '<p class="text-sm text-emerald-800 mt-1">Nota <strong>' + h(res.nota_id) + '</strong> • Total <strong>' + money(res.total_bayar) + '</strong></p>' +
        (Number(res.poin_didapat) ? '<p class="text-sm text-emerald-800 mt-1">' + U.number(res.poin_didapat) + ' poin masuk untuk pelanggan.</p>' : '<p class="text-sm text-emerald-800 mt-1">Tanpa nomor WhatsApp, poin tidak diberikan.</p>') +
        '<button type="button" class="btn btn-outline btn-sm mt-3" data-act="kasir-cetak" data-id="' + h(res.nota_id) + '">Lihat detail</button>' +
        '</div></div>');
      U.toast('Pesanan kasir ' + res.nota_id + ' tersimpan.', 'success');
      state.kasir.lines = [];
      ['kasirNama', 'kasirTelepon', 'kasirCatatan'].forEach(function (id) {
        const el = $(id);
        if (el) el.value = '';
      });
      updateKasirCustomerHint('');
      renderKasirLines();
      await loadData();
      await loadLive(true);
      updateKasirPreview();
    } catch (err) {
      reportError(err, function () { submitKasir(btn); });
    } finally {
      state.kasir.busy = false;
      setLoading(btn, false);
      if (btn) btn.disabled = state.kasir.lines.length === 0;
    }
  }

  /* ----------------------------- Inventori ------------------------------ */
  function inventoryRows() {
    const f = state.filters;
    const q = R.normalizeText(f.inventorySearch);
    const low = settings().low_stock;
    return products().filter(function (p) {
      if (q && R.normalizeText([p.nama_produk, p.id, categoryName(p.kategori_id)].join(' ')).indexOf(q) === -1) return false;
      const stok = Number(p.stok || 0);
      if (f.inventoryStatus === 'low') return stok > 0 && stok <= low;
      if (f.inventoryStatus === 'out') return stok <= 0;
      if (f.inventoryStatus === 'safe') return stok > low;
      return true;
    });
  }

  function renderInventory() {
    const all = products();
    const low = settings().low_stock;
    const sum = summaryCounts(all.map(function (p) {
      return { sisa: Number(p.stok || 0) };
    }));
    let value = 0;
    all.forEach(function (p) { value += Number(p.stok || 0) * Number(p.harga_beli || 0); });
    setText('invTotalSku', String(sum.sku));
    setText('invTotalUnits', U.number(sum.units));
    setText('invLowStock', String(sum.low + sum.out));
    setText('invStockValue', money(value));
    setHtml('inventoryTableBody', inventoryRows().map(function (p) {
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(p.nama_produk) + '</p><p class="text-xs text-slate-500">' + h(p.id) + ' • ' + h(p.satuan || 'pcs') + '</p></td>' +
        '<td>' + h(categoryName(p.kategori_id)) + '</td>' +
        '<td>' + money(p.harga_beli) + '</td>' +
        '<td class="font-extrabold">' + money(p.harga) + '</td>' +
        '<td class="font-extrabold">' + U.number(p.stok) + '</td>' +
        '<td>' + stockBadge(p.stok, low) + '</td>' +
        '<td class="text-right"><button type="button" class="btn btn-outline btn-sm" data-act="mutation-product" data-id="' + h(p.id) + '">' +
        W.icon('plus', 'w-4 h-4') + ' Mutasi</button></td>' +
        '</tr>';
    }).join('') || emptyRow(7, 'Tidak ada produk yang cocok.'));
  }

  function openMutation(produkId, preset) {
    const selected = productById(produkId);
    const options = products().map(function (p) {
      return '<option value="' + h(p.id) + '"' + (selected && p.id === selected.id ? ' selected' : '') + '>' +
        h(p.nama_produk) + ' • sisa ' + p.stok + '</option>';
    }).join('');
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div><label class="label" for="mutProduk">Produk *</label><select id="mutProduk" name="produk_id" class="select" required>' + options + '</select></div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="mutJenis">Jenis *</label><select id="mutJenis" name="jenis" class="select">' +
      '<option value="masuk"' + (preset === 'keluar' ? '' : ' selected') + '>Barang masuk</option>' +
      '<option value="keluar"' + (preset === 'keluar' ? ' selected' : '') + '>Barang keluar</option></select></div>' +
      '<div><label class="label" for="mutJumlah">Jumlah *</label><input id="mutJumlah" name="jumlah" type="number" min="1" value="1" class="input" required></div>' +
      '</div>' +
      '<div><label class="label" for="mutKet">Keterangan</label><input id="mutKet" name="keterangan" class="input" maxlength="200" placeholder="Contoh: Kulakan mingguan"></div>' +
      '<div class="rounded-xl bg-sky-50 border border-sky-100 p-3 text-sm text-sky-900">Stok akhir dihitung server. Barang masuk otomatis memberi tahu pelanggan yang menunggu.</div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Mutasi</button>' +
      '</form>';
    openPanel({
      title: 'Mutasi Stok',
      subtitle: 'Catat barang masuk atau keluar.',
      body: body,
      onSubmit: async function (fd) {
        const payload = {
          produk_id: fd.get('produk_id'),
          jenis: fd.get('jenis'),
          jumlah: Number(fd.get('jumlah')),
          keterangan: fd.get('keterangan')
        };
        const res = await API.stockMutation(payload);
        U.closeModal('panelModal');
        U.toast('Stok ' + res.produk.nama_produk + ' sekarang ' + res.produk.stok + '.', 'success');
        await loadData();
        await loadLive(true);
      }
    });
  }

  /* ------------------------------- Promo -------------------------------- */
  function renderPromo() {
    const list = (state.data.promo || []).slice().sort(function (a, b) {
      return new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0);
    });
    const active = list.filter(function (p) { return p.aktif !== false && R.isActiveWindow(p.mulai, p.selesai); });
    const ending = active.filter(function (p) {
      if (!p.selesai) return false;
      const diff = new Date(p.selesai).getTime() - Date.now();
      return diff > 0 && diff <= 3 * 86400000;
    });
    const discounts = active.map(function (p) {
      const prod = productById(p.produk_id);
      return prod ? R.promoDiscount(prod.harga, p) : 0;
    });
    setHtml('promoSummary',
      statCard('Promo berjalan', String(active.length), 'dihitung otomatis') +
      statCard('Produk didiskon', String(new Set(active.map(function (p) { return p.produk_id; })).size), 'unik') +
      statCard('Diskon terbesar', discounts.length ? money(Math.max.apply(null, discounts)) : money(0), 'per item') +
      statCard('Segera berakhir', String(ending.length), '≤ 3 hari'));
    setHtml('promoTableBody', list.map(function (p) {
      const prod = productById(p.produk_id);
      const price = prod ? R.priceFor(prod, [p], null, new Date()) : null;
      const st = promoStatus(p);
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(prod ? prod.nama_produk : 'Produk terhapus') + '</p><p class="text-xs text-slate-500">' + h(p.produk_id) + '</p></td>' +
        '<td>' + money(prod ? prod.harga : 0) + '</td>' +
        '<td class="font-extrabold text-emerald-700">' + money(price ? price.harga_efektif : 0) + '</td>' +
        '<td>' + h(p.tipe === 'persen' ? p.nilai + '%' : money(p.nilai)) + '</td>' +
        '<td>' + (p.mulai ? U.formatDate(p.mulai) : 'Sekarang') + '</td>' +
        '<td>' + (p.selesai ? U.formatDate(p.selesai) : 'Tanpa batas') + '</td>' +
        '<td><span class="badge ' + st.cls + '">' + h(st.label) + '</span></td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="promo-edit" data-id="' + h(p.id) + '">Ubah</button>' +
        (p.aktif !== false ? '<button type="button" class="btn btn-ghost btn-sm" data-act="promo-stop" data-id="' + h(p.id) + '">Stop</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-sm text-rose-600" data-act="promo-delete" data-id="' + h(p.id) + '">Hapus</button>' +
        '</div></td></tr>';
    }).join('') || emptyRow(8, 'Belum ada promo. Tambahkan promo pertama.'));
  }

  function openPromoForm(id) {
    const promo = (state.data.promo || []).find(function (p) { return String(p.id) === String(id); }) || {};
    const options = products().map(function (p) {
      return '<option value="' + h(p.id) + '"' + (String(promo.produk_id) === String(p.id) ? ' selected' : '') + '>' +
        h(p.nama_produk) + '</option>';
    }).join('');
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div><label class="label" for="promoProduk">Produk *</label><select id="promoProduk" name="produk_id" class="select" required>' + options + '</select></div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="promoTipe">Tipe diskon *</label><select id="promoTipe" name="tipe" class="select">' +
      '<option value="persen"' + (promo.tipe !== 'nominal' ? ' selected' : '') + '>Persen (%)</option>' +
      '<option value="nominal"' + (promo.tipe === 'nominal' ? ' selected' : '') + '>Nominal (Rp)</option></select></div>' +
      '<div><label class="label" for="promoNilai">Nilai diskon *</label><input id="promoNilai" name="nilai" type="number" min="1" step="1" class="input" value="' + h(promo.nilai || '') + '" required></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="promoMulai">Mulai</label><input id="promoMulai" name="mulai" type="date" class="input" value="' + h(String(promo.mulai || '').slice(0, 10)) + '"></div>' +
      '<div><label class="label" for="promoSelesai">Selesai</label><input id="promoSelesai" name="selesai" type="date" class="input" value="' + h(String(promo.selesai || '').slice(0, 10)) + '"></div>' +
      '</div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Promo</button>' +
      '</form>';
    openPanel({
      title: id ? 'Ubah Promo' : 'Tambah Promo',
      subtitle: 'Diskon produk dihitung ulang server saat checkout.',
      body: body,
      onSubmit: async function (fd) {
        await API.savePromo({
          id: promo.id || '',
          produk_id: fd.get('produk_id'),
          tipe: fd.get('tipe'),
          nilai: Number(fd.get('nilai')),
          mulai: fd.get('mulai'),
          selesai: fd.get('selesai'),
          aktif: true
        });
        U.closeModal('panelModal');
        U.toast('Promo berhasil disimpan.', 'success');
        await loadData();
      }
    });
  }

  function openBulkPromo() {
    const opts = categories().map(function (c) {
      return '<option value="' + h(c.id) + '">' + h(c.nama_kategori) + '</option>';
    }).join('');
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div class="rounded-xl bg-amber-50 border border-amber-100 p-3 text-sm text-amber-900">Diskon massal membuat atau memperbarui promo untuk semua produk aktif pada kategori terpilih.</div>' +
      '<div><label class="label" for="bulkKategori">Kategori *</label><select id="bulkKategori" name="kategori" class="select" required>' +
      '<option value="all">Semua kategori</option>' + opts + '</select></div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="bulkTipe">Tipe diskon *</label><select id="bulkTipe" name="tipe" class="select">' +
      '<option value="persen">Persen (%)</option><option value="nominal">Nominal (Rp)</option></select></div>' +
      '<div><label class="label" for="bulkNilai">Nilai diskon *</label><input id="bulkNilai" name="nilai" type="number" min="1" value="10" class="input" required></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="bulkMulai">Mulai</label><input id="bulkMulai" name="mulai" type="date" class="input"></div>' +
      '<div><label class="label" for="bulkSelesai">Selesai</label><input id="bulkSelesai" name="selesai" type="date" class="input"></div>' +
      '</div>' +
      '<button type="submit" class="btn btn-amber w-full">' + W.icon('percent', 'w-5 h-5') + ' Terapkan Diskon</button>' +
      '</form>';
    openPanel({
      title: 'Atur Diskon Massal',
      subtitle: 'Satu pengaturan untuk banyak produk sekaligus.',
      body: body,
      onSubmit: async function (fd) {
        const kategori = fd.get('kategori');
        const tipe = fd.get('tipe');
        const nilai = Number(fd.get('nilai'));
        const mulai = fd.get('mulai');
        const selesai = fd.get('selesai');
        if (!(nilai > 0)) throw new Error('Nilai diskon harus lebih dari 0.');
        if (tipe === 'persen' && nilai > 100) throw new Error('Diskon persen maksimal 100%.');
        const target = products().filter(function (p) {
          return p.aktif !== false && (kategori === 'all' || String(p.kategori_id) === String(kategori));
        });
        if (!target.length) throw new Error('Belum ada produk pada kategori itu.');
        const ok = await U.confirm({
          title: 'Terapkan diskon ke ' + target.length + ' produk?',
          message: 'Diskon ' + (tipe === 'persen' ? nilai + '%' : money(nilai)) + ' akan berlaku sesuai tanggal yang dipilih.',
          confirmText: 'Ya, terapkan'
        });
        if (!ok) return;
        const promos = target.map(function (p) {
          const existing = (state.data.promo || []).find(function (x) { return String(x.produk_id) === String(p.id); });
          return { id: existing ? existing.id : '', produk_id: p.id, tipe: tipe, nilai: nilai, mulai: mulai, selesai: selesai, aktif: true };
        });
        const res = await API.savePromo({ promos: promos });
        U.closeModal('panelModal');
        U.toast((res.promo ? res.promo.length : promos.length) + ' promo produk tersimpan.', 'success');
        await loadData();
      }
    });
  }

  async function stopPromo(id, btn) {
    const ok = await U.confirm({
      title: 'Hentikan promo?',
      message: 'Harga produk akan kembali normal untuk pelanggan baru.',
      confirmText: 'Ya, hentikan',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.stopPromo(id);
      U.toast('Promo dihentikan.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { stopPromo(id, btn); });
    } finally { setLoading(btn, false); }
  }

  async function deletePromo(id, btn) {
    const ok = await U.confirm({
      title: 'Hapus promo?',
      message: 'Catatan promo akan dihapus permanen. Riwayat pesanan tidak berubah.',
      confirmText: 'Ya, hapus',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.deletePromo(id);
      U.toast('Promo dihapus.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { deletePromo(id, btn); });
    } finally { setLoading(btn, false); }
  }

  /* ------------------------------ Voucher ------------------------------- */
  function renderVoucher() {
    if (!state.data) return;
    document.querySelectorAll('[data-voucher-tab]').forEach(function (btn) {
      const active = btn.getAttribute('data-voucher-tab') === state.voucherTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.setAttribute('tabindex', active ? '0' : '-1');
    });
    document.querySelectorAll('[data-voucher-panel]').forEach(function (panel) {
      panel.classList.toggle('hidden', panel.getAttribute('data-voucher-panel') !== state.voucherTab);
    });
    renderVoucherCatalog();
    renderVoucherOwned();
    renderKodePromo();
  }

  function renderVoucherCatalog() {
    const list = state.data.voucher_katalog || [];
    setText('voucherCatalogCount', list.length + ' voucher');
    setHtml('voucherCatalogBody', list.map(function (v) {
      const active = v.aktif !== false && R.isActiveWindow(v.mulai, v.selesai);
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(v.nama) + '</p><p class="text-xs text-slate-500">' + h(v.id) + '</p></td>' +
        '<td class="font-extrabold text-amber-700">' + U.number(v.poin_dibutuhkan) + '</td>' +
        '<td>' + h(v.tipe === 'persen' ? v.nilai + '%' : money(v.nilai)) + '</td>' +
        '<td>' + money(v.min_belanja || 0) + '</td>' +
        '<td>' + U.number(v.masa_berlaku_hari || 30) + ' hari</td>' +
        '<td><span class="badge ' + (active ? 'badge-emerald' : 'badge-slate') + '">' + (active ? 'Aktif' : 'Nonaktif') + '</span></td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="voucher-edit" data-id="' + h(v.id) + '">Ubah</button>' +
        (v.aktif !== false ? '<button type="button" class="btn btn-ghost btn-sm" data-act="voucher-stop" data-id="' + h(v.id) + '">Stop</button>' : '') +
        '</div></td></tr>';
    }).join('') || emptyRow(7, 'Belum ada voucher.'));
  }

  function renderVoucherOwned() {
    const list = state.data.voucher_pelanggan || [];
    setHtml('voucherOwnedBody', list.map(function (v) {
      const effective = v.status_efektif || v.status;
      const cls = effective === 'tersedia' ? 'badge-emerald' : effective === 'terpakai' ? 'badge-sky' : 'badge-slate';
      return '<tr>' +
        '<td class="font-bold text-brand-950">' + h(v.kode) + '</td>' +
        '<td><p class="font-semibold">' + h(v.nama_pelanggan) + '</p><p class="text-xs text-slate-500">' + h(v.telepon || '-') + '</p></td>' +
        '<td>' + h(v.nama) + '</td>' +
        '<td>' + money(v.nilai) + '</td>' +
        '<td><span class="badge ' + cls + '">' + h(effective) + '</span></td>' +
        '<td>' + (v.tgl_kedaluwarsa ? U.formatDate(v.tgl_kedaluwarsa) : '-') + '</td>' +
        '<td>' + h(v.nota_pakai || '-') + '</td>' +
        '</tr>';
    }).join('') || emptyRow(7, 'Belum ada voucher pelanggan.'));
  }

  function renderKodePromo() {
    const list = state.data.kode_promo || [];
    setHtml('kodePromoBody', list.map(function (k) {
      const active = k.aktif !== false && R.isActiveWindow(k.mulai, k.selesai) &&
        !(Number(k.kuota) > 0 && Number(k.terpakai || 0) >= Number(k.kuota));
      return '<tr>' +
        '<td class="font-extrabold text-brand-950">' + h(k.kode) + '</td>' +
        '<td>' + h(k.tipe === 'persen' ? 'Persen' : 'Nominal') + '</td>' +
        '<td>' + h(k.tipe === 'persen' ? k.nilai + '%' : money(k.nilai)) + '</td>' +
        '<td>' + money(k.min_belanja || 0) + '</td>' +
        '<td><p>' + (k.mulai ? U.formatDate(k.mulai) : 'Sekarang') + '</p><p class="text-xs text-slate-500">s.d. ' + (k.selesai ? U.formatDate(k.selesai) : 'tanpa batas') + '</p></td>' +
        '<td>' + U.number(k.terpakai || 0) + ' / ' + (Number(k.kuota) > 0 ? U.number(k.kuota) : '∞') + '</td>' +
        '<td><span class="badge ' + (active ? 'badge-emerald' : 'badge-slate') + '">' + (active ? 'Aktif' : 'Nonaktif') + '</span></td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="kode-edit" data-id="' + h(k.id) + '">Ubah</button>' +
        (k.aktif !== false ? '<button type="button" class="btn btn-ghost btn-sm" data-act="kode-stop" data-id="' + h(k.id) + '">Stop</button>' : '') +
        '</div></td></tr>';
    }).join('') || emptyRow(8, 'Belum ada kode promo.'));
  }

  function openVoucherForm(id) {
    const v = (state.data.voucher_katalog || []).find(function (x) { return String(x.id) === String(id); }) || {};
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div><label class="label" for="vNama">Nama voucher *</label><input id="vNama" name="nama" class="input" value="' + h(v.nama || '') + '" required></div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="vPoin">Poin dibutuhkan *</label><input id="vPoin" name="poin_dibutuhkan" type="number" min="1" class="input" value="' + h(v.poin_dibutuhkan || '') + '" required></div>' +
      '<div><label class="label" for="vTipe">Tipe *</label><select id="vTipe" name="tipe" class="select">' +
      '<option value="nominal"' + (v.tipe !== 'persen' ? ' selected' : '') + '>Nominal (Rp)</option>' +
      '<option value="persen"' + (v.tipe === 'persen' ? ' selected' : '') + '>Persen (%)</option></select></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="vNilai">Nilai voucher *</label><input id="vNilai" name="nilai" type="number" min="1" class="input" value="' + h(v.nilai || '') + '" required></div>' +
      '<div><label class="label" for="vMin">Min. belanja</label><input id="vMin" name="min_belanja" type="number" min="0" class="input" value="' + h(v.min_belanja || 0) + '"></div>' +
      '</div>' +
      '<div><label class="label" for="vHari">Masa berlaku (hari) *</label><input id="vHari" name="masa_berlaku_hari" type="number" min="1" class="input" value="' + h(v.masa_berlaku_hari || 30) + '" required></div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Voucher</button>' +
      '</form>';
    openPanel({
      title: id ? 'Ubah Voucher' : 'Tambah Voucher',
      subtitle: 'Voucher ditukar pelanggan memakai poin.',
      body: body,
      onSubmit: async function (fd) {
        await API.saveVoucherKatalog({
          id: v.id || '',
          nama: fd.get('nama'),
          poin_dibutuhkan: Number(fd.get('poin_dibutuhkan')),
          tipe: fd.get('tipe'),
          nilai: Number(fd.get('nilai')),
          min_belanja: Number(fd.get('min_belanja') || 0),
          masa_berlaku_hari: Number(fd.get('masa_berlaku_hari')),
          aktif: true
        });
        U.closeModal('panelModal');
        U.toast('Voucher berhasil disimpan.', 'success');
        await loadData();
      }
    });
  }

  async function stopVoucher(id, btn) {
    const v = (state.data.voucher_katalog || []).find(function (x) { return String(x.id) === String(id); });
    if (!v) return;
    const ok = await U.confirm({
      title: 'Nonaktifkan voucher?',
      message: 'Voucher tidak bisa ditukar lagi. Voucher yang sudah dimiliki pelanggan tetap berlaku.',
      confirmText: 'Ya, nonaktifkan',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.saveVoucherKatalog(Object.assign({}, v, { aktif: false }));
      U.toast('Voucher dinonaktifkan.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { stopVoucher(id, btn); });
    } finally { setLoading(btn, false); }
  }

  function openKodePromoForm(id) {
    const k = (state.data.kode_promo || []).find(function (x) { return String(x.id) === String(id); }) || {};
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div><label class="label" for="kNama">Kode promo *</label><input id="kNama" name="kode" class="input uppercase" maxlength="20" value="' + h(k.kode || '') + '" placeholder="Contoh: HEMAT10" required></div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="kTipe">Tipe *</label><select id="kTipe" name="tipe" class="select">' +
      '<option value="persen"' + (k.tipe !== 'nominal' ? ' selected' : '') + '>Persen (%)</option>' +
      '<option value="nominal"' + (k.tipe === 'nominal' ? ' selected' : '') + '>Nominal (Rp)</option></select></div>' +
      '<div><label class="label" for="kNilai">Nilai *</label><input id="kNilai" name="nilai" type="number" min="1" class="input" value="' + h(k.nilai || '') + '" required></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="kMin">Min. belanja</label><input id="kMin" name="min_belanja" type="number" min="0" class="input" value="' + h(k.min_belanja || 0) + '"></div>' +
      '<div><label class="label" for="kKuota">Kuota (0 = tanpa batas)</label><input id="kKuota" name="kuota" type="number" min="0" class="input" value="' + h(k.kuota || 0) + '"></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="kMulai">Mulai</label><input id="kMulai" name="mulai" type="date" class="input" value="' + h(String(k.mulai || '').slice(0, 10)) + '"></div>' +
      '<div><label class="label" for="kSelesai">Selesai</label><input id="kSelesai" name="selesai" type="date" class="input" value="' + h(String(k.selesai || '').slice(0, 10)) + '"></div>' +
      '</div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Kode Promo</button>' +
      '</form>';
    openPanel({
      title: id ? 'Ubah Kode Promo' : 'Tambah Kode Promo',
      subtitle: 'Kode umum dipakai di checkout dan tidak bisa digabung voucher.',
      body: body,
      onSubmit: async function (fd) {
        await API.saveKodePromo({
          id: k.id || '',
          kode: fd.get('kode'),
          tipe: fd.get('tipe'),
          nilai: Number(fd.get('nilai')),
          min_belanja: Number(fd.get('min_belanja') || 0),
          kuota: Number(fd.get('kuota') || 0),
          mulai: fd.get('mulai'),
          selesai: fd.get('selesai'),
          aktif: true
        });
        U.closeModal('panelModal');
        U.toast('Kode promo berhasil disimpan.', 'success');
        await loadData();
      }
    });
  }

  async function stopKodePromo(id, btn) {
    const ok = await U.confirm({
      title: 'Hentikan kode promo?',
      message: 'Pelanggan tidak bisa lagi memakai kode ini di checkout.',
      confirmText: 'Ya, hentikan',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.stopKodePromo(id);
      U.toast('Kode promo dihentikan.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { stopKodePromo(id, btn); });
    } finally { setLoading(btn, false); }
  }
  /* -------------------------------- Bon --------------------------------- */
  function renderBon() {
    const list = (state.data.bon || []).slice().sort(function (a, b) {
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
    const outstanding = list.filter(function (b) { return b.status !== 'lunas'; });
    const totalSisa = outstanding.reduce(function (s, b) { return s + Number(b.sisa || 0); }, 0);
    const bulan = new Date().getMonth();
    const tahun = new Date().getFullYear();
    const paid = (state.data.bon_bayar || []).filter(function (b) {
      const d = new Date(b.tanggal);
      return d.getMonth() === bulan && d.getFullYear() === tahun;
    });
    const paidTotal = paid.reduce(function (s, b) { return s + Number(b.jumlah || 0); }, 0);
    const overdue = outstanding.filter(function (b) {
      return b.jatuh_tempo && new Date(b.jatuh_tempo).getTime() < new Date(todayKey() + 'T00:00:00').getTime();
    });
    setHtml('bonSummary',
      statCard('Sisa bon', money(totalSisa), outstanding.length + ' bon aktif', 'text-rose-600') +
      statCard('Bon aktif', String(outstanding.length), 'belum lunas') +
      statCard('Lewat tempo', String(overdue.length), 'perlu ditagih', 'text-amber-600') +
      statCard('Dibayar bulan ini', money(paidTotal), paid.length + ' pembayaran', 'text-emerald-700'));
    setHtml('bonTableBody', list.map(function (b) {
      const c = customerById(b.pelanggan_id) || {};
      const lunas = b.status === 'lunas';
      const cls = lunas ? 'badge-emerald' : b.status === 'sebagian' ? 'badge-amber' : 'badge-rose';
      const late = !lunas && b.jatuh_tempo && new Date(b.jatuh_tempo).getTime() < new Date(todayKey() + 'T00:00:00').getTime();
      return '<tr>' +
        '<td><p class="font-extrabold text-brand-950">' + h(b.id) + '</p><p class="text-xs text-slate-500">' + (b.nota_id ? h(b.nota_id) : 'Bon manual') + '</p></td>' +
        '<td><p class="font-bold">' + h(c.nama_lengkap || 'Pelanggan') + '</p><p class="text-xs text-slate-500">' + h(c.telepon || '-') + '</p></td>' +
        '<td>' + money(b.total) + '</td>' +
        '<td class="font-extrabold ' + (Number(b.sisa) ? 'text-rose-600' : 'text-emerald-700') + '">' + money(b.sisa) + '</td>' +
        '<td>' + (b.jatuh_tempo ? U.formatDate(b.jatuh_tempo) : '-') + (late ? '<p class="text-xs font-bold text-rose-600 mt-0.5">Lewat tempo</p>' : '') + '</td>' +
        '<td><span class="badge ' + cls + '">' + h(lunas ? 'Lunas' : b.status === 'sebagian' ? 'Sebagian' : 'Belum bayar') + '</span></td>' +
        '<td class="max-w-[14rem] truncate">' + h(b.keterangan || '-') + '</td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        (!lunas ? '<button type="button" class="btn btn-primary btn-sm" data-act="bon-pay" data-id="' + h(b.id) + '">Bayar</button>' : '<span class="text-xs font-bold text-emerald-700">Selesai</span>') +
        '</div></td></tr>';
    }).join('') || emptyRow(8, 'Belum ada bon.'));
  }

  function openBonForm() {
    const options = customers().map(function (c) {
      return '<option value="' + h(c.id) + '">' + h(c.nama_lengkap) + ' • ' + h(c.telepon || '-') + '</option>';
    }).join('');
    const due = U.localDateKey(U.addDays(new Date(), 14));
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div><label class="label" for="bonCust">Pelanggan *</label><select id="bonCust" name="pelanggan_id" class="select" required>' + options + '</select></div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="bonTotal">Nilai bon *</label><input id="bonTotal" name="total" type="number" min="1" step="500" class="input" required></div>' +
      '<div><label class="label" for="bonDue">Jatuh tempo</label><input id="bonDue" name="jatuh_tempo" type="date" class="input" value="' + due + '"></div>' +
      '</div>' +
      '<div><label class="label" for="bonKet">Keterangan</label><input id="bonKet" name="keterangan" class="input" maxlength="300" placeholder="Contoh: Belanja mingguan"></div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Bon</button>' +
      '</form>';
    openPanel({
      title: 'Buat Bon',
      subtitle: 'Catat utang belanja pelanggan.',
      body: body,
      onSubmit: async function (fd) {
        await API.createBon({
          pelanggan_id: fd.get('pelanggan_id'),
          total: Number(fd.get('total')),
          jatuh_tempo: fd.get('jatuh_tempo'),
          keterangan: fd.get('keterangan')
        });
        U.closeModal('panelModal');
        U.toast('Bon berhasil dibuat.', 'success');
        await loadData();
      }
    });
  }

  function openPayBon(id) {
    const bon = (state.data.bon || []).find(function (b) { return String(b.id) === String(id); });
    if (!bon) { U.errorToast('Bon tidak ditemukan.'); return; }
    const c = customerById(bon.pelanggan_id) || {};
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div class="rounded-xl bg-slate-50 p-3"><p class="text-sm text-slate-500">Bon ' + h(bon.id) + ' • ' + h(c.nama_lengkap || 'Pelanggan') + '</p>' +
      '<p class="font-display text-2xl font-extrabold text-brand-950 mt-1">Sisa ' + money(bon.sisa) + '</p></div>' +
      '<div><label class="label" for="payJumlah">Jumlah bayar *</label><input id="payJumlah" name="jumlah" type="number" min="1" max="' + Number(bon.sisa) + '" class="input" value="' + Number(bon.sisa) + '" required></div>' +
      '<div><label class="label" for="payKet">Keterangan</label><input id="payKet" name="keterangan" class="input" maxlength="300" placeholder="Opsional"></div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('check-circle', 'w-5 h-5') + ' Simpan Pembayaran</button>' +
      '</form>';
    openPanel({
      title: 'Bayar Bon',
      subtitle: 'Sisa bon dihitung ulang server.',
      body: body,
      onSubmit: async function (fd) {
        await API.payBon({ bon_id: bon.id, jumlah: Number(fd.get('jumlah')), keterangan: fd.get('keterangan') });
        U.closeModal('panelModal');
        U.toast('Pembayaran bon tersimpan.', 'success');
        await loadData();
      }
    });
  }

  /* ----------------------------- Pelanggan ------------------------------ */
  function renderCustomers() {
    const list = customers().filter(function (c) {
      const q = R.normalizeText(state.filters.customerSearch);
      if (!q) return true;
      return R.normalizeText([c.nama_lengkap, c.telepon, c.alamat, c.kelurahan, c.kecamatan].join(' ')).indexOf(q) !== -1;
    });
    const all = customers();
    setText('custTotal', String(all.length));
    setText('custActive', String(all.filter(function (c) { return Number(c.total_belanja || 0) > 0; }).length));
    setText('custPoints', U.number(all.reduce(function (s, c) { return s + Number(c.poin || 0); }, 0)));
    setText('custRevenue', money(all.reduce(function (s, c) { return s + Number(c.total_belanja || 0); }, 0)));
    setHtml('customersTableBody', list.map(function (c) {
      const warung = String(c.tipe || '').toLowerCase() === 'warung';
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(c.nama_lengkap) + '</p><p class="text-xs text-slate-500">' + h(c.id) + '</p></td>' +
        '<td><p>' + h(c.telepon || '-') + '</p>' + (c.telepon ? '<a class="text-xs font-bold text-emerald-700" href="' + h(R.whatsappLink(c.telepon, 'Halo ' + c.nama_lengkap + ', ini ' + C.STORE.nama + '.')) + '" target="_blank" rel="noopener">Chat WhatsApp</a>' : '') + '</td>' +
        '<td class="max-w-[16rem]"><p class="truncate">' + h(c.alamat || '-') + '</p><p class="text-xs text-slate-500">' + h([c.kelurahan, c.kecamatan].filter(Boolean).join(', ')) + '</p></td>' +
        '<td><span class="badge ' + (warung ? 'badge-violet' : 'badge-slate') + '">' + (warung ? 'Warung / Reseller' : 'Umum') + '</span></td>' +
        '<td class="font-extrabold text-amber-700">' + U.number(c.poin || 0) + '</td>' +
        '<td class="font-extrabold">' + money(c.total_belanja) + '</td>' +
        '<td class="text-right"><button type="button" class="btn btn-outline btn-sm" data-act="customer-toggle" data-id="' + h(c.id) + '">' +
        (warung ? 'Jadikan Umum' : 'Jadikan Warung') + '</button></td></tr>';
    }).join('') || emptyRow(7, 'Belum ada pelanggan yang cocok.'));
  }

  async function toggleCustomerType(id, btn) {
    const c = customerById(id);
    if (!c) return;
    const next = String(c.tipe || '').toLowerCase() === 'warung' ? 'umum' : 'warung';
    const ok = await U.confirm({
      title: next === 'warung' ? 'Jadikan pelanggan warung?' : 'Kembalikan ke harga umum?',
      message: next === 'warung'
        ? c.nama_lengkap + ' akan mendapat harga reseller bila tersedia.'
        : c.nama_lengkap + ' akan kembali memakai harga umum.',
      confirmText: 'Ya, ubah',
      icon: 'users'
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.markCustomerType({ pelanggan_id: id, tipe: next });
      U.toast('Tipe pelanggan diperbarui.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { toggleCustomerType(id, btn); });
    } finally { setLoading(btn, false); }
  }

  /* ------------------------------- Alert -------------------------------- */
  function renderAlerts() {
    const list = (state.data.stok_alert || []).slice().sort(function (a, b) {
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
    setText('alertWaiting', String(list.filter(function (a) { return a.status === 'menunggu'; }).length));
    setText('alertDone', String(list.filter(function (a) { return a.status !== 'menunggu'; }).length));
    setHtml('alertTableBody', list.map(function (a) {
      const p = productById(a.produk_id) || {};
      const waiting = a.status === 'menunggu';
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(p.nama_produk || a.produk_id) + '</p><p class="text-xs text-slate-500">Sisa ' + U.number(p.stok || 0) + '</p></td>' +
        '<td>' + h(a.nama || 'Pelanggan') + '</td>' +
        '<td>' + h(U.formatPhone(a.telepon)) + '</td>' +
        '<td><span class="badge ' + (waiting ? 'badge-amber' : 'badge-emerald') + '">' + h(waiting ? 'Menunggu' : 'Sudah dikabari') + '</span></td>' +
        '<td>' + U.timeAgo(a.created_at) + '</td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        (waiting ? '<button type="button" class="btn btn-wa btn-sm" data-act="alert-notify" data-id="' + h(a.id) + '">Kabari</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-sm text-rose-600" data-act="alert-delete" data-id="' + h(a.id) + '">Hapus</button>' +
        '</div></td></tr>';
    }).join('') || emptyRow(6, 'Belum ada pelanggan menunggu stok.'));
  }

  async function notifyAlert(id, btn) {
    setLoading(btn, true, 'Menyiapkan...');
    try {
      const res = await API.notifyAlert({ id: id });
      U.toast('Pesan WhatsApp siap dikirim.', 'success');
      const body = '<div class="space-y-4">' +
        '<div class="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-900">Status daftar tunggu sudah diubah menjadi "sudah dikabari".</div>' +
        '<div class="rounded-xl border border-slate-200 p-3"><p class="text-xs font-bold uppercase text-slate-500">Pesan</p>' +
        '<p class="text-sm text-slate-700 mt-2 whitespace-pre-wrap">' + h(res.pesan) + '</p></div>' +
        '<a class="btn btn-wa w-full" href="' + h(res.wa_link) + '" target="_blank" rel="noopener">' + W.icon('whatsapp', 'w-5 h-5') + ' Buka WhatsApp</a>' +
        '</div>';
      openPanel({ title: 'Kabari Pelanggan', subtitle: res.produk.nama_produk + ' sudah tersedia.', body: body });
      await loadData();
    } catch (err) {
      reportError(err, function () { notifyAlert(id, btn); });
    } finally { setLoading(btn, false); }
  }

  async function deleteAlert(id, btn) {
    const ok = await U.confirm({
      title: 'Hapus daftar tunggu?',
      message: 'Pelanggan ini tidak lagi muncul di daftar tunggu stok.',
      confirmText: 'Ya, hapus',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.deleteAlert(id);
      U.toast('Daftar tunggu dihapus.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { deleteAlert(id, btn); });
    } finally { setLoading(btn, false); }
  }

  /* ----------------------------- Pengaturan ----------------------------- */
  function renderSettings() {
    const s = settings();
    const map = {
      setTokoLat: s.toko_lat,
      setTokoLng: s.toko_lng,
      setRadius: s.radius_gratis_km,
      setMinFree: s.min_belanja_gratis_ongkir,
      setFaktor: s.faktor_jalan,
      setMaxKm: s.maks_jarak_antar_km,
      setTarifRadius: s.tarif_dalam_radius,
      setTarifKm: s.tarif_per_km,
      setJamBuka: s.jam_buka,
      setJamTutup: s.jam_tutup,
      setPoin: s.poin_per_poin || s.poin_per_rupiah,
      setLowStock: s.low_stock
    };
    Object.keys(map).forEach(function (id) {
      const el = $(id);
      if (el) el.value = map[id] == null ? '' : map[id];
    });
    renderZones();
    renderBackup();
    renderFontUI();
    renderOpenToggle();
  }

  function renderZones() {
    const list = (state.data.zona_ongkir || []).slice().sort(function (a, b) {
      return Number(a.jarak_km) - Number(b.jarak_km);
    });
    setHtml('zoneTableBody', list.map(function (z) {
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(z.kelurahan) + '</p><p class="text-xs text-slate-500">' + h(z.kecamatan || '-') + '</p></td>' +
        '<td>' + U.number(z.jarak_km) + ' km</td>' +
        '<td>' + money(z.tarif) + '</td>' +
        '<td><span class="badge ' + (z.aktif !== false ? 'badge-emerald' : 'badge-slate') + '">' + (z.aktif !== false ? 'Aktif' : 'Nonaktif') + '</span></td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="zone-edit" data-id="' + h(z.id) + '">Ubah</button>' +
        (z.aktif !== false ? '<button type="button" class="btn btn-ghost btn-sm" data-act="zone-stop" data-id="' + h(z.id) + '">Stop</button>' : '') +
        '</div></td></tr>';
    }).join('') || emptyRow(5, 'Belum ada zona ongkir.'));
  }

  function renderBackup() {
    const meta = (state.data && state.data.meta) || {};
    const last = meta.backup_terakhir;
    setText('backupLast', last ? 'Terakhir: ' + U.formatDateTime(last) : 'Belum pernah dicadangkan.');
    const log = (state.data && state.data.backup_log) || [];
    setHtml('backupLogList', log.slice(0, 4).map(function (b) {
      const jumlah = b.jumlah || {};
      return '<div class="flex items-center gap-2 rounded-xl border border-slate-100 p-2.5">' +
        '<span class="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 grid place-items-center">' + W.icon('save', 'w-4 h-4') + '</span>' +
        '<div class="min-w-0 flex-1"><p class="text-sm font-bold text-brand-950 truncate">' + h(b.nama || 'Cadangan') + '</p>' +
        '<p class="text-xs text-slate-500">' + U.formatDateTime(b.waktu) + ' • ' + U.number(jumlah.produk || 0) + ' produk, ' + U.number(jumlah.pesanan || 0) + ' pesanan</p></div></div>';
    }).join('') || '<p class="text-sm text-slate-500">Belum ada riwayat cadangan.</p>');
  }

  async function saveSettingsForm(e, btn) {
    e.preventDefault();
    const val = function (id) { const el = $(id); return el ? el.value : ''; };
    const payload = {
      toko_lat: Number(val('setTokoLat')),
      toko_lng: Number(val('setTokoLng')),
      radius_gratis_km: Number(val('setRadius')),
      min_belanja_gratis_ongkir: Number(val('setMinFree')),
      faktor_jalan: Number(val('setFaktor')),
      maks_jarak_antar_km: Number(val('setMaxKm')),
      tarif_dalam_radius: Number(val('setTarifRadius')),
      tarif_per_km: Number(val('setTarifKm')),
      jam_buka: val('setJamBuka'),
      jam_tutup: val('setJamTutup'),
      poin_per_rupiah: Number(val('setPoin')),
      low_stock: Number(val('setLowStock')),
      toko_buka: settings().toko_buka
    };
    if (!(payload.radius_gratis_km >= 0) || !(payload.maks_jarak_antar_km > 0)) {
      U.errorToast('Periksa lagi angka radius dan maksimal jarak.');
      return;
    }
    setLoading(btn, true, 'Menyimpan...');
    try {
      await API.saveSettings(payload);
      U.toast('Pengaturan toko tersimpan.', 'success');
      await loadData();
      renderSettings();
    } catch (err) {
      reportError(err, function () { saveSettingsForm(e, btn); });
    } finally { setLoading(btn, false); }
  }

  async function toggleStore(btn) {
    const s = settings();
    const next = s.toko_buka === false;
    if (!next) {
      const ok = await U.confirm({
        title: 'Tutup toko sekarang?',
        message: 'Pelanggan masih bisa melihat katalog, tetapi pesanan baru akan diproses saat toko dibuka lagi.',
        confirmText: 'Ya, tutup toko',
        danger: true
      });
      if (!ok) return;
    }
    setLoading(btn, true);
    try {
      await API.saveSettings({ toko_buka: next });
      U.toast(next ? 'Toko sekarang dibuka.' : 'Toko sekarang ditutup.', 'success');
      await loadData();
      renderOpenToggle();
    } catch (err) {
      reportError(err, function () { toggleStore(btn); });
    } finally { setLoading(btn, false); }
  }

  function openZoneForm(id) {
    const z = (state.data.zona_ongkir || []).find(function (x) { return String(x.id) === String(id); }) || {};
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="zKel">Kelurahan *</label><input id="zKel" name="kelurahan" class="input" value="' + h(z.kelurahan || '') + '" required></div>' +
      '<div><label class="label" for="zKec">Kecamatan</label><input id="zKec" name="kecamatan" class="input" value="' + h(z.kecamatan || '') + '"></div>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div><label class="label" for="zJarak">Jarak (km) *</label><input id="zJarak" name="jarak_km" type="number" min="0.1" step="0.1" class="input" value="' + h(z.jarak_km || '') + '" required></div>' +
      '<div><label class="label" for="zTarif">Tarif (Rp) *</label><input id="zTarif" name="tarif" type="number" min="0" step="500" class="input" value="' + h(z.tarif || 0) + '" required></div>' +
      '</div>' +
      '<div class="rounded-xl bg-sky-50 border border-sky-100 p-3 text-sm text-sky-900">Zona dipakai bila GPS tidak tersedia. Jarak di atas maksimal antar akan ditolak.</div>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Zona</button>' +
      '</form>';
    openPanel({
      title: id ? 'Ubah Zona Ongkir' : 'Tambah Zona Ongkir',
      subtitle: 'Cadangan perhitungan ongkir.',
      body: body,
      onSubmit: async function (fd) {
        await API.saveZona({
          id: z.id || '',
          kelurahan: fd.get('kelurahan'),
          kecamatan: fd.get('kecamatan'),
          jarak_km: Number(fd.get('jarak_km')),
          tarif: Number(fd.get('tarif')),
          aktif: true
        });
        U.closeModal('panelModal');
        U.toast('Zona ongkir tersimpan.', 'success');
        await loadData();
      }
    });
  }

  async function stopZone(id, btn) {
    const z = (state.data.zona_ongkir || []).find(function (x) { return String(x.id) === String(id); });
    if (!z) return;
    const ok = await U.confirm({
      title: 'Nonaktifkan zona?',
      message: 'Zona ' + z.kelurahan + ' tidak lagi dipakai untuk menghitung ongkir.',
      confirmText: 'Ya, nonaktifkan',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.saveZona(Object.assign({}, z, { aktif: false }));
      U.toast('Zona dinonaktifkan.', 'success');
      await loadData();
    } catch (err) {
      reportError(err, function () { stopZone(id, btn); });
    } finally { setLoading(btn, false); }
  }

  /* ------------------------------ Katalog ------------------------------- */
  function renderCatalog() {
    const q = R.normalizeText(state.filters.catalogSearch);
    const list = products().filter(function (p) {
      if (!q) return true;
      return R.normalizeText([p.nama_produk, p.id, categoryName(p.kategori_id), p.alias].join(' ')).indexOf(q) !== -1;
    });
    setText('catalogCountLabel', list.length + ' produk');
    const low = settings().low_stock;
    setHtml('catalogTableBody', list.map(function (p) {
      return '<tr>' +
        '<td><div class="flex items-center gap-2.5">' +
        '<img src="' + h(U.safeImage(p.gambar)) + '" alt="" class="w-10 h-10 rounded-lg object-cover bg-slate-100" onerror="' + h(U.fallbackImage) + '">' +
        '<div class="min-w-0"><p class="font-bold text-brand-950 truncate">' + h(p.nama_produk) + '</p><p class="text-xs text-slate-500">' + h(p.id) + '</p></div></div></td>' +
        '<td>' + h(categoryName(p.kategori_id)) + '</td>' +
        '<td class="font-extrabold">' + money(p.harga) + '</td>' +
        '<td>' + (Number(p.harga_reseller) > 0 ? money(p.harga_reseller) : '<span class="text-slate-400">-</span>') + '</td>' +
        '<td class="font-extrabold">' + U.number(p.stok) + ' <span class="text-xs font-normal text-slate-500">' + h(p.satuan || 'pcs') + '</span></td>' +
        '<td>' + (p.badge_status ? '<span class="badge badge-sky">' + h(p.badge_status) + '</span>' : '<span class="text-slate-400">-</span>') + '</td>' +
        '<td><span class="badge ' + (p.aktif !== false ? 'badge-emerald' : 'badge-slate') + '">' + (p.aktif !== false ? 'Tampil' : 'Disembunyikan') + '</span> ' + stockBadge(p.stok, low) + '</td>' +
        '<td class="text-right"><div class="flex justify-end gap-1.5">' +
        '<button type="button" class="btn btn-outline btn-sm" data-act="catalog-edit" data-id="' + h(p.id) + '">Ubah</button>' +
        '<button type="button" class="btn btn-ghost btn-sm text-rose-600" data-act="catalog-delete" data-id="' + h(p.id) + '">Hapus</button>' +
        '</div></td></tr>';
    }).join('') || emptyRow(8, 'Tidak ada produk yang cocok.'));
  }

  function openProductForm(id) {
    const p = productById(id) || {};
    const catOptions = categories().map(function (c) {
      return '<option value="' + h(c.id) + '"' + (String(p.kategori_id) === String(c.id) ? ' selected' : '') + '>' + h(c.nama_kategori) + '</option>';
    }).join('');
    const body = '<form id="panelForm" class="space-y-4">' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
      '<div class="sm:col-span-2"><label class="label" for="pNama">Nama produk *</label><input id="pNama" name="nama_produk" class="input" value="' + h(p.nama_produk || '') + '" required></div>' +
      '<div><label class="label" for="pKategori">Kategori *</label><select id="pKategori" name="kategori_id" class="select" required>' + catOptions + '</select></div>' +
      '<div><label class="label" for="pSatuan">Satuan</label><input id="pSatuan" name="satuan" class="input" value="' + h(p.satuan || 'pcs') + '"></div>' +
      '<div><label class="label" for="pHarga">Harga jual *</label><input id="pHarga" name="harga" type="number" min="1" step="500" class="input" value="' + h(p.harga || '') + '" required></div>' +
      '<div><label class="label" for="pBeli">Harga beli</label><input id="pBeli" name="harga_beli" type="number" min="0" step="500" class="input" value="' + h(p.harga_beli || 0) + '"></div>' +
      '<div><label class="label" for="pReseller">Harga reseller</label><input id="pReseller" name="harga_reseller" type="number" min="0" step="500" class="input" value="' + h(p.harga_reseller || 0) + '"></div>' +
      '<div><label class="label" for="pStok">Stok *</label><input id="pStok" name="stok" type="number" min="0" class="input" value="' + h(p.stok == null ? 0 : p.stok) + '" required></div>' +
      '<div><label class="label" for="pMin">Min. order</label><input id="pMin" name="min_order" type="number" min="1" class="input" value="' + h(p.min_order || 1) + '"></div>' +
      '<div><label class="label" for="pBadge">Badge</label><input id="pBadge" name="badge_status" class="input" maxlength="20" value="' + h(p.badge_status || '') + '" placeholder="Contoh: Terlaris"></div>' +
      '<div class="sm:col-span-2"><label class="label" for="pAlias">Alias pencarian</label><input id="pAlias" name="alias" class="input" value="' + h(p.alias || '') + '" placeholder="Contoh: minyak goreng murah"></div>' +
      '<div class="sm:col-span-2"><label class="label" for="pGambar">URL gambar</label><input id="pGambar" name="gambar" class="input" value="' + h(p.gambar || '') + '" placeholder="img/..."></div>' +
      '<div class="sm:col-span-2"><label class="label" for="pDesk">Deskripsi</label><textarea id="pDesk" name="deskripsi" class="input" rows="2" maxlength="300">' + h(p.deskripsi || '') + '</textarea></div>' +
      '</div>' +
      '<label class="flex items-center gap-2 text-sm font-bold text-slate-700"><input type="checkbox" name="aktif" class="w-5 h-5" ' + (p.aktif !== false ? 'checked' : '') + '> Tampilkan di toko</label>' +
      '<button type="submit" class="btn btn-primary w-full">' + W.icon('save', 'w-5 h-5') + ' Simpan Produk</button>' +
      '</form>';
    openPanel({
      title: id ? 'Ubah Produk' : 'Tambah Produk',
      subtitle: 'Perubahan stok tercatat di log.',
      body: body,
      onSubmit: async function (fd) {
        await API.saveProduct({
          id: p.id || '',
          nama_produk: fd.get('nama_produk'),
          kategori_id: fd.get('kategori_id'),
          satuan: fd.get('satuan'),
          harga: Number(fd.get('harga')),
          harga_beli: Number(fd.get('harga_beli') || 0),
          harga_reseller: Number(fd.get('harga_reseller') || 0),
          stok: Number(fd.get('stok')),
          min_order: Number(fd.get('min_order') || 1),
          badge_status: fd.get('badge_status'),
          alias: fd.get('alias'),
          gambar: fd.get('gambar'),
          deskripsi: fd.get('deskripsi'),
          aktif: fd.get('aktif') === 'on'
        });
        U.closeModal('panelModal');
        U.toast('Produk berhasil disimpan.', 'success');
        await loadData();
        await loadLive(true);
      }
    });
  }

  async function deleteProduct(id, btn) {
    const p = productById(id);
    if (!p) return;
    const ok = await U.confirm({
      title: 'Hapus produk?',
      message: 'Produk ' + p.nama_produk + ' akan dihapus dari katalog. Riwayat pesanan lama tetap tersimpan.',
      confirmText: 'Ya, hapus',
      danger: true
    });
    if (!ok) return;
    setLoading(btn, true);
    try {
      await API.deleteProduct(id);
      U.toast('Produk dihapus.', 'success');
      await loadData();
      await loadLive(true);
    } catch (err) {
      reportError(err, function () { deleteProduct(id, btn); });
    } finally { setLoading(btn, false); }
  }

  /* ----------------------------- Stok & Log ----------------------------- */
  function renderStoklog() {
    const rows = liveRows();
    setHtml('dailyReconBody', rows.map(function (r) {
      const selisih = r.awal + r.masuk - r.keluar - r.sisa;
      return '<tr>' +
        '<td><p class="font-bold text-brand-950">' + h(r.nama) + '</p><p class="text-xs text-slate-500">' + h(r.id) + '</p></td>' +
        '<td>' + U.number(r.awal) + '</td>' +
        '<td class="text-emerald-700 font-bold">+' + U.number(r.masuk) + '</td>' +
        '<td class="text-rose-700 font-bold">−' + U.number(r.keluar) + '</td>' +
        '<td class="font-extrabold">' + U.number(r.sisa) + '</td>' +
        '<td><button type="button" class="btn btn-outline btn-sm" data-act="recon-check" data-id="' + h(r.id) + '">Hitung ulang</button></td>' +
        '<td>' + (selisih === 0 ? '<span class="recon-ok">Cocok</span>' : '<span class="recon-bad">Selisih ' + U.number(selisih) + '</span>') + '</td></tr>';
    }).join('') || emptyRow(7, 'Belum ada data stok hari ini.'));

    const q = R.normalizeText(state.filters.logSearch);
    const logs = (state.data.stok_log || []).filter(function (log) {
      if (state.filters.logType !== 'all' && log.jenis !== state.filters.logType) return false;
      if (!q) return true;
      return R.normalizeText([log.nama_produk, log.keterangan, log.referensi, log.produk_id].join(' ')).indexOf(q) !== -1;
    });
    setText('logCountLabel', logs.length + ' catatan');
    setHtml('stockLogTableBody', logs.map(function (log) {
      return '<tr>' +
        '<td><p>' + U.formatDate(log.tanggal) + '</p><p class="text-xs text-slate-500">' + U.formatTime(log.tanggal) + '</p></td>' +
        '<td><p class="font-bold text-brand-950">' + h(log.nama_produk) + '</p><p class="text-xs text-slate-500">' + h(log.produk_id || '-') + '</p></td>' +
        '<td><span class="badge ' + (log.jenis === 'masuk' ? 'badge-emerald' : 'badge-rose') + '">' + h(log.jenis === 'masuk' ? 'Masuk' : 'Keluar') + '</span></td>' +
        '<td class="font-extrabold ' + (log.jenis === 'masuk' ? 'text-emerald-700' : 'text-rose-700') + '">' + (log.jenis === 'masuk' ? '+' : '−') + U.number(log.jumlah) + '</td>' +
        '<td>' + U.number(log.stok_sebelum) + ' → <strong>' + U.number(log.stok_sesudah) + '</strong></td>' +
        '<td class="max-w-[16rem] truncate">' + h(log.keterangan || '-') + '</td>' +
        '<td>' + h(log.referensi || '-') + '</td></tr>';
    }).join('') || emptyRow(7, 'Tidak ada catatan yang cocok.'));
  }

  function checkRecon(id) {
    const r = liveRows().find(function (x) { return String(x.id) === String(id); });
    if (!r) return;
    const selisih = r.awal + r.masuk - r.keluar - r.sisa;
    if (selisih === 0) {
      U.toast(r.nama + ' cocok: ' + r.awal + ' + ' + r.masuk + ' − ' + r.keluar + ' = ' + r.sisa + '.', 'success');
    } else {
      U.errorToast(r.nama + ' selisih ' + selisih + '. Periksa log mutasi.', function () { loadLive(false); }, 'Rekonsiliasi');
    }
  }

  /* ------------------------------- Panel -------------------------------- */
  function openPanel(opts) {
    const o = opts || {};
    setText('panelTitle', o.title || 'Detail');
    setText('panelSubtitle', o.subtitle || '');
    setHtml('panelBody', o.body || '');
    U.openModal('panelModal');
    W.hydrateIcons($('panelBody'));
    if (typeof o.onMount === 'function') o.onMount($('panelBody'));
    if (typeof o.onSubmit === 'function') {
      const form = $('panelForm');
      if (!form) return;
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (form.dataset.busy === '1') return;
        form.dataset.busy = '1';
        const btn = form.querySelector('[type="submit"]');
        setLoading(btn, true, 'Menyimpan...');
        try {
          await o.onSubmit(new FormData(form), form);
        } catch (err) {
          reportError(err, function () { form.requestSubmit(); });
        } finally {
          form.dataset.busy = '';
          setLoading(btn, false);
        }
      });
    }
  }

  /* ------------------------------ Ringkasan ----------------------------- */
  async function openSummary(btn) {
    setLoading(btn, true, 'Menyiapkan...');
    try {
      const res = await API.dailySummary();
      state.lastSummary = res;
      const body = '<div class="space-y-4">' +
        '<div class="rounded-xl bg-slate-50 border border-slate-200 p-4">' +
        '<p class="text-xs font-bold uppercase text-slate-500">Pesan siap kirim</p>' +
        '<pre class="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed">' + h(res.pesan) + '</pre></div>' +
        '<div class="grid sm:grid-cols-2 gap-2">' +
        '<a class="btn btn-wa" href="' + h(res.wa_link) + '" target="_blank" rel="noopener">' + W.icon('whatsapp', 'w-5 h-5') + ' Kirim WhatsApp</a>' +
        '<button type="button" class="btn btn-outline" data-act="summary-copy">' + W.icon('copy', 'w-5 h-5') + ' Salin Pesan</button>' +
        '</div>' +
        '<p class="field-hint">Ringkasan otomatis juga bisa dikirim lewat pemicu harian Apps Script (email opsional).</p>' +
        '</div>';
      openPanel({ title: 'Ringkasan Hari Ini', subtitle: U.todayLong(), body: body });
    } catch (err) {
      reportError(err, function () { openSummary(btn); }, 'Ringkasan gagal dibuat');
    } finally { setLoading(btn, false); }
  }

  /* -------------------------------- Bantuan ----------------------------- */
  function openHelp(step) {
    const steps = [
      {
        title: '1. Lihat pekerjaan hari ini',
        text: 'Halaman Hari Ini menampilkan omset, pesanan baru, dan stok kritis. Tekan tombol besar untuk langsung membuka Kasir, Pesanan, atau Tambah Stok.'
      },
      {
        title: '2. Proses pesanan pelanggan',
        text: 'Buka Pesanan, cari nota, lalu tekan tombol status berikutnya. Stok dan poin dihitung ulang otomatis oleh server.'
      },
      {
        title: '3. Jaga stok dan harga',
        text: 'Stok Live diperbarui otomatis saat halaman terlihat. Gunakan Promo untuk diskon, dan Pengaturan untuk ongkir, huruf besar, serta cadangan data.'
      }
    ];
    const idx = Math.max(0, Math.min(2, Number(step) || 0));
    const s = steps[idx];
    const body = '<div class="space-y-4">' +
      '<div class="flex items-center gap-2">' +
      [0, 1, 2].map(function (i) {
        return '<span class="h-2 flex-1 rounded-full ' + (i <= idx ? 'bg-emerald-600' : 'bg-slate-200') + '"></span>';
      }).join('') + '</div>' +
      '<div class="rounded-2xl bg-brand-50 border border-brand-100 p-4">' +
      '<p class="text-sm font-extrabold text-brand-700">Langkah ' + (idx + 1) + ' dari 3</p>' +
      '<h3 class="font-display text-xl font-extrabold text-brand-950 mt-1">' + h(s.title) + '</h3>' +
      '<p class="text-sm text-slate-700 mt-2 leading-relaxed">' + h(s.text) + '</p></div>' +
      '<div class="flex gap-2">' +
      (idx > 0 ? '<button type="button" class="btn btn-outline flex-1" data-act="tour-back" data-step="' + (idx - 1) + '">Kembali</button>' : '') +
      (idx < 2
        ? '<button type="button" class="btn btn-primary flex-1" data-act="tour-next" data-step="' + (idx + 1) + '">Lanjut</button>'
        : '<button type="button" class="btn btn-primary flex-1" data-act="tour-done">Selesai</button>') +
      '</div>' +
      '<p class="text-center text-sm text-slate-500">Butuh bantuan lagi? Tekan tombol tanda tanya di kanan atas.</p>' +
      '</div>';
    openPanel({ title: 'Panduan Singkat', subtitle: 'Tiga langkah memakai konsol pemilik.', body: body });
  }

  /* ------------------------------ Aksi klik ----------------------------- */
  async function handleAction(el) {
    const act = el.getAttribute('data-act');
    const id = el.getAttribute('data-id') || '';
    switch (act) {
      case 'font-set': {
        const n = U.applyFontScale(Number(el.getAttribute('data-size')));
        renderFontUI();
        U.toast('Ukuran huruf ' + U.fontScaleLabel(n) + '.', 'success');
        break;
      }
      case 'mutation-product': openMutation(id); break;
      case 'order-detail': openOrderDetail(id); break;
      case 'order-next': await updateOrder(id, el.getAttribute('data-status'), el); break;
      case 'order-cancel': await cancelOrReturn(id, 'cancel', el); break;
      case 'order-return': await cancelOrReturn(id, 'return', el); break;
      case 'kasir-inc': kasirAdjust(id, 1); break;
      case 'kasir-dec': kasirAdjust(id, -1); break;
      case 'kasir-remove':
        state.kasir.lines = state.kasir.lines.filter(function (x) { return String(x.produk_id) !== String(id); });
        renderKasirLines();
        updateKasirPreview();
        break;
      case 'kasir-cetak': openOrderDetail(id); break;
      case 'promo-edit': openPromoForm(id); break;
      case 'promo-stop': await stopPromo(id, el); break;
      case 'promo-delete': await deletePromo(id, el); break;
      case 'voucher-edit': openVoucherForm(id); break;
      case 'voucher-stop': await stopVoucher(id, el); break;
      case 'kode-edit': openKodePromoForm(id); break;
      case 'kode-stop': await stopKodePromo(id, el); break;
      case 'bon-pay': openPayBon(id); break;
      case 'customer-toggle': await toggleCustomerType(id, el); break;
      case 'alert-notify': await notifyAlert(id, el); break;
      case 'alert-delete': await deleteAlert(id, el); break;
      case 'zone-edit': openZoneForm(id); break;
      case 'zone-stop': await stopZone(id, el); break;
      case 'catalog-edit': openProductForm(id); break;
      case 'catalog-delete': await deleteProduct(id, el); break;
      case 'recon-check': checkRecon(id); break;
      case 'tour-next': openHelp(el.getAttribute('data-step')); break;
      case 'tour-back': openHelp(el.getAttribute('data-step')); break;
      case 'tour-done':
        U.closeModal('panelModal');
        U.storage.set(C.TOUR_KEY, true);
        U.toast('Panduan selesai. Selamat berjualan!', 'success');
        break;
      case 'summary-copy':
        if (state.lastSummary) U.copy(state.lastSummary.pesan);
        break;
      default: break;
    }
  }

  function bindEvents() {
    const loginForm = $('loginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);

    const togglePin = $('togglePin');
    if (togglePin) {
      togglePin.addEventListener('click', function () {
        const input = $('adminPin');
        if (!input) return;
        const showPin = input.type === 'password';
        input.type = showPin ? 'text' : 'password';
        togglePin.setAttribute('aria-label', showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN');
      });
    }

    const logoutBtn = $('logoutButton');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);

    const resetBtn = $('resetDemoBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', async function () {
        const ok = await U.confirm({
          title: 'Reset data demo?',
          message: 'Semua produk, pesanan, dan pengaturan demo di browser ini akan dikembalikan ke contoh awal.',
          confirmText: 'Ya, reset',
          danger: true
        });
        if (!ok) return;
        try {
          API.resetDemo();
          U.session.remove(C.SESSION_ADMIN_KEY);
          location.reload();
        } catch (err) { reportError(err); }
      });
    }

    const openSb = $('openSidebar');
    if (openSb) openSb.addEventListener('click', openSidebar);
    const mobileMore = $('mobileMoreBtn');
    if (mobileMore) mobileMore.addEventListener('click', openSidebar);
    const closeSb = $('closeSidebar');
    if (closeSb) closeSb.addEventListener('click', closeSidebar);
    const backdrop = $('sidebarBackdrop');
    if (backdrop) backdrop.addEventListener('click', closeSidebar);

    const refreshBtn = $('refreshDataBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', refreshAll);
    const fontBtn = $('fontCycleBtn');
    if (fontBtn) {
      fontBtn.addEventListener('click', function () {
        const n = U.applyFontScale(U.nextFontScale());
        renderFontUI();
        U.toast('Ukuran huruf ' + U.fontScaleLabel(n) + '.', 'success');
      });
    }
    const openBtn = $('openToggleBtn');
    if (openBtn) openBtn.addEventListener('click', function () { toggleStore(openBtn); });
    const openBtn2 = $('openToggleSettings');
    if (openBtn2) openBtn2.addEventListener('click', function () { toggleStore(openBtn2); });
    const helpBtn = $('helpBtn');
    if (helpBtn) helpBtn.addEventListener('click', function () { openHelp(0); });

    const retry = $('offlineRetryBtn');
    if (retry) {
      retry.addEventListener('click', async function () {
        setLoading(retry, true, 'Mencoba...');
        try {
          await loadData();
          await loadLive(false);
          if (!state.offline) U.toast('Koneksi pulih.', 'success');
        } finally { setLoading(retry, false); }
      });
    }

    const liveRefresh = $('liveRefreshBtn');
    if (liveRefresh) {
      liveRefresh.addEventListener('click', async function () {
        setLoading(liveRefresh, true, 'Memuat...');
        try { await loadLive(false); } finally { setLoading(liveRefresh, false); }
      });
    }
    const todayRefresh = $('todayStockRefresh');
    if (todayRefresh) {
      todayRefresh.addEventListener('click', async function () {
        setLoading(todayRefresh, true, 'Memuat...');
        try { await loadLive(false); renderTodayStock(); } finally { setLoading(todayRefresh, false); }
      });
    }
    const liveReset = $('liveResetBtn');
    if (liveReset) {
      liveReset.addEventListener('click', function () {
        state.filters.liveSearch = '';
        state.filters.liveStatus = 'all';
        if ($('liveSearch')) $('liveSearch').value = '';
        if ($('liveStatusFilter')) $('liveStatusFilter').value = 'all';
        renderLive();
      });
    }

    const refreshOrders = $('refreshOrdersBtn');
    if (refreshOrders) refreshOrders.addEventListener('click', function () { loadData({ toast: true }); });
    const clearOrders = $('clearOrderFilter');
    if (clearOrders) {
      clearOrders.addEventListener('click', function () {
        resetOrderFilters();
        renderOrders();
      });
    }

    const orderSelectAll = $('orderSelectAll');
    if (orderSelectAll) {
      orderSelectAll.addEventListener('change', function () {
        if (orderSelectAll.checked) selectAllVisibleOrders();
        else clearOrderSelection();
      });
    }
    const bulkAll = $('orderBulkAll');
    if (bulkAll) bulkAll.addEventListener('click', selectAllVisibleOrders);
    const bulkClear = $('orderBulkClear');
    if (bulkClear) bulkClear.addEventListener('click', clearOrderSelection);
    const bulkApply = $('orderBulkApply');
    if (bulkApply) bulkApply.addEventListener('click', function () { applyBulkOrderStatus(bulkApply); });
    const pickList = $('orderPickList');
    if (pickList) pickList.addEventListener('click', printPickList);

    const clearInv = $('clearInventoryFilter');
    if (clearInv) {
      clearInv.addEventListener('click', function () {
        state.filters.inventorySearch = '';
        state.filters.inventoryStatus = 'all';
        if ($('inventorySearch')) $('inventorySearch').value = '';
        if ($('inventoryStatusFilter')) $('inventoryStatusFilter').value = 'all';
        renderInventory();
      });
    }
    const clearLog = $('clearLogFilter');
    if (clearLog) {
      clearLog.addEventListener('click', function () {
        state.filters.logSearch = '';
        state.filters.logType = 'all';
        if ($('logSearch')) $('logSearch').value = '';
        if ($('logTypeFilter')) $('logTypeFilter').value = 'all';
        renderStoklog();
      });
    }

    const addProduct = $('addProductBtn');
    if (addProduct) addProduct.addEventListener('click', function () { openProductForm(); });
    const mutationBtn = $('stockMutationBtn');
    if (mutationBtn) mutationBtn.addEventListener('click', function () { openMutation(); });
    const addPromo = $('addPromoBtn');
    if (addPromo) addPromo.addEventListener('click', function () { openPromoForm(); });
    const bulkPromo = $('bulkPromoBtn');
    if (bulkPromo) bulkPromo.addEventListener('click', openBulkPromo);
    const addVoucher = $('addVoucherBtn');
    if (addVoucher) addVoucher.addEventListener('click', function () { openVoucherForm(); });
    const addKode = $('addKodePromoBtn');
    if (addKode) addKode.addEventListener('click', function () { openKodePromoForm(); });
    const addBon = $('addBonBtn');
    if (addBon) addBon.addEventListener('click', openBonForm);
    const addZone = $('addZoneBtn');
    if (addZone) addZone.addEventListener('click', function () { openZoneForm(); });
    const refreshAlert = $('refreshAlertBtn');
    if (refreshAlert) refreshAlert.addEventListener('click', function () { loadData({ toast: true }); });
    const backupBtn = $('backupBtn');
    if (backupBtn) {
      backupBtn.addEventListener('click', async function () {
        setLoading(backupBtn, true, 'Membuat cadangan...');
        try {
          const res = await API.backup();
          U.toast('Cadangan dibuat: ' + res.nama + '.', 'success');
          await loadData();
        } catch (err) {
          reportError(err, function () { backupBtn.click(); }, 'Cadangan gagal');
        } finally { setLoading(backupBtn, false); }
      });
    }
    const sumBtn = $('summaryBtn');
    if (sumBtn) sumBtn.addEventListener('click', function () { openSummary(sumBtn); });
    const sumWa = $('summaryWaBtn');
    if (sumWa) sumWa.addEventListener('click', function () { openSummary(sumWa); });
    const daily = $('dailySummaryBtn');
    if (daily) daily.addEventListener('click', function () { openSummary(daily); });

    const settingsForm = $('settingsForm');
    if (settingsForm) {
      settingsForm.addEventListener('submit', function (e) {
        saveSettingsForm(e, settingsForm.querySelector('[type="submit"]'));
      });
    }

    const kasirAddBtn = $('kasirAddBtn');
    if (kasirAddBtn) kasirAddBtn.addEventListener('click', kasirAdd);
    const kasirReset = $('kasirResetBtn');
    if (kasirReset) kasirReset.addEventListener('click', resetKasir);
    const kasirSubmitBtn = $('kasirSubmit');
    if (kasirSubmitBtn) kasirSubmitBtn.addEventListener('click', function () { submitKasir(kasirSubmitBtn); });
    const kasirProduct = $('kasirProduct');
    if (kasirProduct) kasirProduct.addEventListener('change', updateKasirStockNote);
    const kasirMetode = $('kasirMetode');
    if (kasirMetode) kasirMetode.addEventListener('change', syncKasirBank);
    const kasirQty = $('kasirQty');
    if (kasirQty) {
      kasirQty.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); kasirAdd(); }
      });
    }
    const kasirTel = $('kasirTelepon');
    if (kasirTel) {
      kasirTel.addEventListener('input', U.debounce(function () {
        updateKasirCustomerHint(kasirTel.value);
        updateKasirPreview();
      }, 250));
    }

    document.addEventListener('click', function (e) {
      const nav = e.target.closest('[data-view]');
      if (nav) {
        e.preventDefault();
        switchView(nav.getAttribute('data-view'));
        return;
      }
      const rangeBtn = e.target.closest('[data-dash-range]');
      if (rangeBtn) {
        e.preventDefault();
        if (!state.data) return;
        state.dashRange = rangeBtn.getAttribute('data-dash-range');
        renderToday();
        return;
      }
      const dashBtn = e.target.closest('[data-dash]');
      if (dashBtn) {
        e.preventDefault();
        if (!state.data) return;
        handleDash(dashBtn.getAttribute('data-dash'));
        return;
      }
      const tab = e.target.closest('[data-voucher-tab]');
      if (tab) {
        state.voucherTab = tab.getAttribute('data-voucher-tab');
        renderVoucher();
        return;
      }
      const retryLoad = e.target.closest('[data-retry-load]');
      if (retryLoad) {
        e.preventDefault();
        loadData();
        return;
      }
      const act = e.target.closest('[data-act]');
      if (act) {
        e.preventDefault();
        handleAction(act);
      }
    });

    const voucherTablist = document.querySelector('[role="tablist"][aria-label="Jenis voucher"]');
    if (voucherTablist) {
      voucherTablist.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
        const tabs = Array.prototype.slice.call(voucherTablist.querySelectorAll('[data-voucher-tab]'));
        const idx = tabs.indexOf(document.activeElement);
        if (idx === -1) return;
        e.preventDefault();
        let nextIdx = idx;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
        if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') nextIdx = 0;
        if (e.key === 'End') nextIdx = tabs.length - 1;
        const next = tabs[nextIdx];
        state.voucherTab = next.getAttribute('data-voucher-tab');
        renderVoucher();
        next.focus();
      });
    }

    const filterMap = {
      orderSearch: function () { renderOrders(); },
      liveSearch: function () { renderLive(); },
      inventorySearch: function () { renderInventory(); },
      catalogSearch: function () { renderCatalog(); },
      customerSearch: function () { renderCustomers(); },
      logSearch: function () { renderStoklog(); }
    };
    const handlers = {};
    Object.keys(filterMap).forEach(function (id) {
      handlers[id] = U.debounce(filterMap[id], 220);
    });
    document.addEventListener('input', function (e) {
      const id = e.target.id;
      if (handlers[id]) {
        if (id === 'orderSearch') state.filters.orderSearch = e.target.value;
        if (id === 'liveSearch') state.filters.liveSearch = e.target.value;
        if (id === 'inventorySearch') state.filters.inventorySearch = e.target.value;
        if (id === 'catalogSearch') state.filters.catalogSearch = e.target.value;
        if (id === 'customerSearch') state.filters.customerSearch = e.target.value;
        if (id === 'logSearch') state.filters.logSearch = e.target.value;
        handlers[id]();
      }
    });
    document.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches('[data-order-select]')) {
        const id = e.target.getAttribute('data-id');
        if (e.target.checked) state.selectedOrders[id] = true;
        else delete state.selectedOrders[id];
        syncOrderSelectionUI();
        return;
      }
      const id = e.target.id;
      if (id === 'orderStatusFilter') { state.filters.orderStatus = e.target.value; renderOrders(); }
      if (id === 'orderPaymentFilter') { state.filters.orderPayment = e.target.value; renderOrders(); }
      if (id === 'orderDateFrom') { state.filters.orderFrom = e.target.value; renderOrders(); }
      if (id === 'orderDateTo') { state.filters.orderTo = e.target.value; renderOrders(); }
      if (id === 'liveStatusFilter') { state.filters.liveStatus = e.target.value; renderLive(); }
      if (id === 'inventoryStatusFilter') { state.filters.inventoryStatus = e.target.value; renderInventory(); }
      if (id === 'logTypeFilter') { state.filters.logType = e.target.value; renderStoklog(); }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopLivePolling();
      } else if (state.loggedIn) {
        if (state.view === 'stok-live' || state.view === 'hari-ini') loadLive(true).then(scheduleLive);
      }
    });
    window.addEventListener('online', function () {
      if (!state.loggedIn) return;
      loadData();
      loadLive(false);
    });
    window.addEventListener('offline', function () {
      markOffline('Perangkat sedang offline. Data yang tampil mungkin sudah lama.');
    });
    window.addEventListener('hashchange', function () {
      if (!state.loggedIn) return;
      const next = String(window.location.hash || '').replace(/^#/, '');
      if (VIEW_META[next] && next !== state.view) switchView(next);
    });
  }

  /* -------------------------------- Boot -------------------------------- */
  U.initUI();
  U.initFontScale();
  W.hydrateIcons(document);
  bindEvents();

  const hashView = String(window.location.hash || '').replace(/^#/, '');
  if (VIEW_META[hashView]) state.view = hashView;

  if (hasSession()) {
    showApp();
  } else {
    showLogin();
    const pin = $('adminPin');
    if (pin) setTimeout(function () { try { pin.focus(); } catch (e) {} }, 150);
  }
})(window.WGK = window.WGK || {});
