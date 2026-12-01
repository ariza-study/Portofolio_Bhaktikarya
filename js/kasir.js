/* ==========================================================================
   Aplikasi Kasir (POS) & Daftar Harga — Warung Grosir Bhakti Karya
   --------------------------------------------------------------------------
   Menghubungkan halaman kasir.html ke Google Apps Script Web App (atau
   fallback lokal MockDB/localStorage saat mode demo atau offline).
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG || {};
  const U = W.U;
  const R = W.Rules;
  const API = W.API;

  const LOGO_PATH = 'img/Logo Bhaktikarya.jpeg';
  const PLACEHOLDER_PATH = 'img/placeholder.svg';
  const OFFLINE_QUEUE_KEY = 'wgk_kasir_offline_queue_v1';
  const CACHE_KEY = 'wgk_kasir_snapshot_v1';

  const state = {
    products: [],
    categories: [],
    promos: [],
    kodePromo: [],
    customers: [],
    settings: R.mergeSettings(CFG.SETTINGS),
    meta: {},

    search: '',
    category: 'semua',
    viewMode: 'grid',
    mobileTab: 'catalog',

    cart: [],
    selectedCustomerId: '',
    customerName: '',
    customerPhone: '',
    priceTier: 'normal',

    promoCodeInput: '',
    appliedPromo: null,

    payMethod: 'cash',
    cashReceived: '',
    bankChoice: 'BCA',
    bonDueDate: '',
    orderNote: '',

    paperWidth: 58,
    offlineMode: false,
    isDemoSession: false,
    isSubmitting: false,
    lastReceipt: null
  };

  function $(id) {
    return document.getElementById(id);
  }

  function isActiveFlag(val) {
    if (val === false || val === 0) return false;
    const s = String(val === undefined || val === null ? 'true' : val).trim().toLowerCase();
    return s !== 'false' && s !== '0' && s !== 'nonaktif' && s !== 'tidak';
  }

  function safeImg(url) {
    const raw = String(url || '').trim();
    if (!raw || raw === '-') return PLACEHOLDER_PATH;
    if (/^assets\/img\//i.test(raw)) return raw.replace(/^assets\//i, '');
    if (/^(https?:\/\/|data:image\/|img\/)/i.test(raw)) return raw;
    return PLACEHOLDER_PATH;
  }

  function normalizeProduct(raw, categoryMap) {
    const catId = String(raw.kategori_id || '');
    const catObj = categoryMap[catId] || {};
    return Object.assign({}, raw, {
      id: String(raw.id || ''),
      nama_produk: String(raw.nama_produk || ''),
      kategori_id: catId,
      nama_kategori: String(raw.nama_kategori || raw.kategori_nama || catObj.nama_kategori || 'Lainnya'),
      kategori_nama: String(raw.kategori_nama || raw.nama_kategori || catObj.nama_kategori || 'Lainnya'),
      harga: R.num(raw.harga),
      harga_lama: R.num(raw.harga_lama),
      stok: R.num(raw.stok),
      badge_status: String(raw.badge_status || ''),
      gambar: String(raw.gambar || ''),
      harga_reseller: R.num(raw.harga_reseller),
      alias: String(raw.alias || raw.nama_alias || ''),
      satuan: String(raw.satuan || 'pcs'),
      min_order: Math.max(1, R.num(raw.min_order) || 1),
      aktif: isActiveFlag(raw.aktif)
    });
  }

  function normalizeCategories(list) {
    return (list || []).slice().sort(function (a, b) {
      const ua = R.num(a.urutan || 999);
      const ub = R.num(b.urutan || 999);
      if (ua !== ub) return ua - ub;
      return String(a.nama_kategori || '').localeCompare(String(b.nama_kategori || ''), 'id');
    });
  }

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getOfflineQueue() {
    const q = readStorage(OFFLINE_QUEUE_KEY, []);
    return Array.isArray(q) ? q : [];
  }

  function saveOfflineQueue(list) {
    writeStorage(OFFLINE_QUEUE_KEY, list || []);
    renderQueueBadge();
  }

  function renderQueueBadge() {
    const btn = $('syncQueueBtn');
    const txt = $('syncQueueCount');
    if (!btn || !txt) return;
    const count = getOfflineQueue().length;
    btn.classList.toggle('hidden', count === 0);
    txt.textContent = count + ' antrean offline';
  }

  function setConnectionStatus(mode, customText) {
    const pill = $('connStatusPill');
    const txt = $('connStatusText');
    if (!pill || !txt) return;
    pill.classList.remove('conn-online', 'conn-offline', 'conn-loading');
    if (mode === 'online') {
      pill.classList.add('conn-online');
      txt.textContent = customText || 'Online - Tersinkron';
    } else if (mode === 'offline') {
      pill.classList.add('conn-offline');
      txt.textContent = customText || 'Mode Offline';
    } else {
      pill.classList.add('conn-loading');
      txt.textContent = customText || 'Menghubungkan...';
    }
  }

  function activeCustomerForPricing() {
    return { tipe: state.priceTier === 'warung' ? 'warung' : 'umum' };
  }

  function getEnrichedProduct(product) {
    const enriched = R.enrichProduct(product, state.promos, activeCustomerForPricing(), new Date());
    if (product.harga_lama > enriched.harga_efektif && enriched.harga_efektif >= product.harga) {
      enriched.harga_coret = product.harga_lama;
    } else if (enriched.harga_efektif < enriched.harga_normal) {
      enriched.harga_coret = enriched.harga_normal;
    } else {
      enriched.harga_coret = 0;
    }
    return enriched;
  }

  function isSellable(product) {
    return product.aktif !== false && R.num(product.stok) > 0;
  }

  function filteredProducts() {
    const q = state.search.trim();
    const list = state.products.map(getEnrichedProduct).filter(function (p) {
      if (state.category === 'promo') {
        if (!(p.promo && p.harga_efektif < p.harga_normal)) return false;
      } else if (state.category !== 'semua') {
        if (String(p.kategori_id) !== String(state.category)) return false;
      }
      if (!q) return true;
      const needle = q.toLowerCase();
      if (String(p.id || '').toLowerCase().indexOf(needle) !== -1) return true;
      return R.searchScore(p, q) > 0;
    });

    if (q) {
      const needle = q.toLowerCase();
      list.sort(function (a, b) {
        const aId = String(a.id || '').toLowerCase() === needle ? 100 : 0;
        const bId = String(b.id || '').toLowerCase() === needle ? 100 : 0;
        if (bId !== aId) return bId - aId;
        return R.searchScore(b, q) - R.searchScore(a, q);
      });
    } else {
      list.sort(function (a, b) {
        const aOut = isSellable(a) ? 0 : 1;
        const bOut = isSellable(b) ? 0 : 1;
        if (aOut !== bOut) return aOut - bOut;
        return String(a.nama_produk).localeCompare(String(b.nama_produk), 'id');
      });
    }
    return list;
  }

  function cartQtyOf(produkId) {
    const found = state.cart.find(function (c) { return String(c.produk_id) === String(produkId); });
    return found ? found.jumlah : 0;
  }

  function computeCartSummary() {
    const customer = activeCustomerForPricing();
    const now = new Date();
    const lines = [];
    let subtotalNormal = 0;
    let subtotalEfektif = 0;
    let totalItems = 0;

    state.cart.forEach(function (entry) {
      const product = state.products.find(function (p) { return String(p.id) === String(entry.produk_id); });
      if (!product) return;
      const priced = R.priceFor(product, state.promos, customer, now);
      const qty = Math.max(1, R.num(entry.jumlah));
      const lineNormal = priced.harga_normal * qty;
      const lineTotal = priced.harga_efektif * qty;
      subtotalNormal += lineNormal;
      subtotalEfektif += lineTotal;
      totalItems += qty;
      lines.push({
        produk_id: product.id,
        nama_produk: product.nama_produk,
        satuan: product.satuan || 'pcs',
        stok: product.stok,
        min_order: product.min_order || 1,
        jumlah: qty,
        harga_normal: priced.harga_normal,
        harga_satuan: priced.harga_efektif,
        harga_reseller: priced.harga_reseller,
        diskon_promo: priced.diskon_promo,
        diskon_reseller: priced.diskon_reseller,
        subtotal: lineTotal,
        tipe_harga: priced.tipe_harga
      });
    });

    const itemDiscount = Math.max(0, subtotalNormal - subtotalEfektif);
    let promoDiscount = 0;
    let promoError = '';
    if (state.appliedPromo && state.appliedPromo.kode) {
      const check = R.validatePromoCode({
        kode: state.appliedPromo.kode,
        daftar: state.kodePromo,
        subtotal_setelah_promo: subtotalEfektif,
        now: now
      });
      if (check.ok) {
        promoDiscount = check.diskon;
      } else {
        promoError = check.alasan;
      }
    }

    const totalDiscount = itemDiscount + promoDiscount;
    const grandTotal = Math.max(0, subtotalEfektif - promoDiscount);

    return {
      lines: lines,
      totalItems: totalItems,
      subtotalNormal: subtotalNormal,
      subtotalEfektif: subtotalEfektif,
      itemDiscount: itemDiscount,
      promoDiscount: promoDiscount,
      promoError: promoError,
      totalDiscount: totalDiscount,
      grandTotal: grandTotal
    };
  }

  /* ============================ RENDER UI ============================ */

  function renderMeta() {
    const s = state.settings;
    const ship = $('posShippingBanner');
    if (ship) {
      ship.textContent = 'Gratis ongkir minimal ' + U.rupiah(s.min_belanja_gratis_ongkir) +
        ' dalam radius ' + s.radius_gratis_km + ' km · Antar maks ' + s.maks_jarak_antar_km + ' km.';
    }
    const updated = state.meta.stok_diperbarui || state.meta.server_time;
    const stamp = $('posStockUpdated');
    if (stamp) {
      stamp.textContent = updated ? 'Stok diperbarui: ' + U.formatDateTime(updated) : 'Siap bertransaksi';
    }
    const addr = $('catalogPrintAddress');
    if (addr && CFG.STORE) {
      addr.textContent = (CFG.STORE.alamat || 'Cilangkap, Tapos, Depok') +
        (CFG.STORE.jam_buka ? ' · ' + CFG.STORE.jam_buka : '');
    }
    const printShip = $('catalogPrintShipping');
    if (printShip && ship) printShip.textContent = ship.textContent;
  }

  function renderCategoryPills() {
    const wrap = $('posCategoryPills');
    if (!wrap) return;
    const pills = [
      { id: 'semua', label: 'Semua', extraClass: '' },
      { id: 'promo', label: 'Promo', extraClass: 'promo-pill' }
    ].concat(state.categories.map(function (c) {
      return { id: String(c.id), label: c.nama_kategori, extraClass: '' };
    }));

    wrap.innerHTML = pills.map(function (pill) {
      const active = String(state.category) === pill.id ? ' active' : '';
      return '<button type="button" role="tab" aria-selected="' + (active ? 'true' : 'false') +
        '" class="kasir-cat-pill ' + pill.extraClass + active + '" data-cat-id="' + U.escape(pill.id) + '">' +
        (pill.id === 'promo' ? W.icon('tag', 'w-3.5 h-3.5') : '') +
        '<span>' + U.escape(pill.label) + '</span></button>';
    }).join('');
  }

  function renderProducts() {
    const rows = filteredProducts();
    const grid = $('posProductGrid');
    const tableWrap = $('posProductTableWrap');
    const tbody = $('posProductTableBody');
    const empty = $('posEmptyState');
    const countEl = $('posProductCount');

    if (countEl) countEl.textContent = rows.length + ' SKU';

    const hasRows = rows.length > 0;
    if (empty) empty.classList.toggle('hidden', hasRows);
    if (grid) grid.classList.toggle('hidden', !hasRows || state.viewMode !== 'grid');
    if (tableWrap) tableWrap.classList.toggle('hidden', !hasRows || state.viewMode !== 'table');

    if (!hasRows) return;

    if (state.viewMode === 'grid' && grid) {
      grid.innerHTML = rows.map(function (p) {
        const sellable = isSellable(p);
        const qty = cartQtyOf(p.id);
        const low = p.stok > 0 && p.stok <= (state.settings.low_stock || 10);
        const imgSrc = safeImg(p.gambar);
        const stockBadge = !p.aktif
          ? '<span class="rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700">Nonaktif</span>'
          : p.stok <= 0
            ? '<span class="rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">Habis</span>'
            : low
              ? '<span class="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">Sisa ' + U.escape(p.stok) + '</span>'
              : '<span class="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">Stok ' + U.escape(p.stok) + '</span>';
        const promoTag = p.promo
          ? '<span class="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">' + U.escape(p.promo.badge || 'Promo') + '</span>'
          : (p.badge_status ? '<span class="rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-800">' + U.escape(p.badge_status) + '</span>' : '');

        return '<button type="button" class="kasir-prod-card' + (qty > 0 ? ' in-cart' : '') + (!sellable ? ' is-out' : '') +
          '" data-add-product="' + U.escape(p.id) + '"' + (!sellable ? ' disabled' : '') + '>' +
          '<div class="kasir-prod-thumb">' +
            '<img src="' + U.escape(imgSrc) + '" onerror="this.onerror=null;this.src=\'' + PLACEHOLDER_PATH + '\';" alt="' + U.escape(p.nama_produk) + '" loading="lazy">' +
            (qty > 0 ? '<span class="kasir-qty-pill">' + qty + '</span>' : '') +
          '</div>' +
          '<div class="mt-2 flex flex-wrap items-center gap-1">' + stockBadge + promoTag + '</div>' +
          '<p class="mt-1.5 line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">' + U.escape(p.nama_produk) + '</p>' +
          '<p class="mt-0.5 text-[11px] font-semibold text-slate-500">' + U.escape(p.id) + ' · ' + U.escape(p.satuan) + '</p>' +
          '<div class="mt-auto pt-2">' +
            (p.harga_coret > p.harga_efektif ? '<span class="block text-xs font-semibold text-slate-400 line-through">' + U.rupiah(p.harga_coret) + '</span>' : '') +
            '<span class="block text-base font-extrabold ' + (p.tipe_harga === 'warung' ? 'text-sky-700' : 'text-emerald-700') + '">' + U.rupiah(p.harga_efektif) + '</span>' +
          '</div>' +
        '</button>';
      }).join('');
    } else if (tbody) {
      tbody.innerHTML = rows.map(function (p) {
        const sellable = isSellable(p);
        const qty = cartQtyOf(p.id);
        const stokLabel = !p.aktif
          ? '<span class="badge badge-slate">Nonaktif</span>'
          : p.stok <= 0
            ? '<span class="badge badge-rose">Habis</span>'
            : '<span class="font-bold text-slate-700">' + U.escape(p.stok) + '</span>';

        return '<tr class="' + (!sellable ? 'opacity-60' : '') + '">' +
          '<td>' +
            '<div class="font-extrabold text-slate-900">' + U.escape(p.nama_produk) + '</div>' +
            '<div class="text-xs font-semibold text-slate-500">' + U.escape(p.id) + (p.alias ? ' · ' + U.escape(p.alias) : '') + '</div>' +
          '</td>' +
          '<td class="text-xs font-bold text-slate-600">' + U.escape(p.nama_kategori) + '</td>' +
          '<td class="whitespace-nowrap text-xs font-semibold text-slate-600">' + U.escape(p.satuan) + '</td>' +
          '<td class="whitespace-nowrap">' + stokLabel + '</td>' +
          '<td class="whitespace-nowrap text-right">' +
            (p.harga_coret > p.harga_efektif ? '<span class="mr-1.5 text-xs text-slate-400 line-through">' + U.rupiah(p.harga_coret) + '</span>' : '') +
            '<span class="font-extrabold text-slate-900">' + U.rupiah(p.harga_efektif) + '</span>' +
          '</td>' +
          '<td class="whitespace-nowrap text-right">' +
            '<button type="button" class="inline-flex min-h-[2.2rem] items-center gap-1 rounded-lg bg-sky-600 px-3 py-1 text-xs font-extrabold text-white transition hover:bg-sky-700 disabled:bg-slate-300 disabled:cursor-not-allowed" data-add-product="' + U.escape(p.id) + '"' + (!sellable ? ' disabled' : '') + '>' +
              W.icon('plus', 'w-3.5 h-3.5') +
              '<span>' + (qty > 0 ? 'Tambah (' + qty + ')' : 'Tambah') + '</span>' +
            '</button>' +
          '</td>' +
        '</tr>';
      }).join('');
    }
  }

  function renderCustomerOptions() {
    const select = $('posCustomerSelect');
    if (!select) return;
    const current = state.selectedCustomerId;
    select.innerHTML = '<option value="">Pelanggan Umum (Walk-in)</option>' +
      state.customers.map(function (c) {
        const tipeBadge = String(c.tipe || '').toLowerCase() === 'warung' ? ' [Reseller]' : '';
        const phone = c.telepon ? ' (' + c.telepon + ')' : '';
        return '<option value="' + U.escape(c.id) + '">' + U.escape(c.nama_lengkap) + U.escape(phone + tipeBadge) + '</option>';
      }).join('');
    select.value = current;
  }

  function renderBankOptions() {
    const select = $('posBankSelect');
    const detail = $('posBankDetail');
    if (!select) return;
    const banks = (CFG.PAYMENTS && CFG.PAYMENTS.transfer && CFG.PAYMENTS.transfer.banks) || [];
    if (banks.length && !select.dataset.hydrated) {
      select.innerHTML = banks.map(function (b) {
        return '<option value="' + U.escape(String(b.bank || '').toUpperCase()) + '">' + U.escape(b.bank) + ' — ' + U.escape(b.rekening) + '</option>';
      }).join('');
      select.dataset.hydrated = '1';
      state.bankChoice = select.value || 'BCA';
    }
    if (detail) {
      const picked = banks.find(function (b) { return String(b.bank || '').toUpperCase() === String(state.bankChoice).toUpperCase(); });
      detail.textContent = picked
        ? 'Rek. ' + picked.bank + ': ' + picked.rekening + ' a.n. ' + picked.an
        : 'Pastikan bukti transfer sudah diterima kasir.';
    }
  }

  function renderCartAndTotals() {
    const summary = computeCartSummary();
    const listEl = $('posCartList');
    const emptyEl = $('posCartEmpty');
    const cartSummaryEl = $('cartItemSummary');
    const mobileBadge = $('mobileCartBadge');
    const mobileBarCount = $('mobileBarCount');
    const mobileBarTotal = $('mobileBarTotal');

    if (cartSummaryEl) {
      cartSummaryEl.textContent = summary.totalItems
        ? summary.lines.length + ' jenis · ' + summary.totalItems + ' unit'
        : 'Belum ada barang dipilih';
    }
    if (mobileBadge) mobileBadge.textContent = String(summary.totalItems);
    if (mobileBarCount) mobileBarCount.textContent = summary.totalItems + ' item';
    if (mobileBarTotal) mobileBarTotal.textContent = U.rupiah(summary.grandTotal);

    if (emptyEl) emptyEl.classList.toggle('hidden', summary.lines.length > 0);
    if (listEl) {
      listEl.innerHTML = summary.lines.map(function (line) {
        return '<div class="kasir-cart-line">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="min-w-0">' +
              '<p class="truncate text-sm font-extrabold text-slate-900">' + U.escape(line.nama_produk) + '</p>' +
              '<p class="text-xs font-semibold text-slate-500">' + U.rupiah(line.harga_satuan) + ' / ' + U.escape(line.satuan) +
                (line.harga_satuan < line.harga_normal ? ' <span class="text-emerald-600">(hemat ' + U.rupiah(line.harga_normal - line.harga_satuan) + ')</span>' : '') +
              '</p>' +
            '</div>' +
            '<button type="button" class="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" data-remove-line="' + U.escape(line.produk_id) + '" aria-label="Hapus item">' +
              W.icon('trash', 'w-4 h-4') +
            '</button>' +
          '</div>' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-1.5">' +
              '<button type="button" class="kasir-qty-step" data-step-qty="-1" data-line-id="' + U.escape(line.produk_id) + '" aria-label="Kurangi jumlah">' + W.icon('minus', 'w-3.5 h-3.5') + '</button>' +
              '<input type="number" min="1" max="' + U.escape(line.stok) + '" value="' + line.jumlah + '" class="kasir-qty-input" data-input-qty="' + U.escape(line.produk_id) + '" aria-label="Jumlah">' +
              '<button type="button" class="kasir-qty-step" data-step-qty="1" data-line-id="' + U.escape(line.produk_id) + '" aria-label="Tambah jumlah">' + W.icon('plus', 'w-3.5 h-3.5') + '</button>' +
            '</div>' +
            '<p class="text-sm font-extrabold text-slate-900">' + U.rupiah(line.subtotal) + '</p>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    if ($('sumSubtotal')) $('sumSubtotal').textContent = U.rupiah(summary.subtotalNormal);
    if ($('sumDiscountRow')) $('sumDiscountRow').classList.toggle('hidden', summary.totalDiscount <= 0);
    if ($('sumDiscount')) $('sumDiscount').textContent = '- ' + U.rupiah(summary.totalDiscount);
    if ($('sumGrandTotal')) $('sumGrandTotal').textContent = U.rupiah(summary.grandTotal);

    const promoFeedback = $('posPromoFeedback');
    const clearPromoBtn = $('posClearPromoBtn');
    if (clearPromoBtn) clearPromoBtn.classList.toggle('hidden', !state.appliedPromo);
    if (promoFeedback) {
      if (state.appliedPromo) {
        promoFeedback.classList.remove('hidden', 'text-emerald-700', 'text-rose-600');
        if (summary.promoError) {
          promoFeedback.classList.add('text-rose-600');
          promoFeedback.textContent = summary.promoError;
        } else {
          promoFeedback.classList.add('text-emerald-700');
          promoFeedback.textContent = 'Kode ' + state.appliedPromo.kode + ' aktif (-' + U.rupiah(summary.promoDiscount) + ')';
        }
      } else {
        promoFeedback.classList.add('hidden');
        promoFeedback.textContent = '';
      }
    }

    updatePaymentCalculator(summary);
    return summary;
  }

  function updatePaymentCalculator(summary) {
    const s = summary || computeCartSummary();
    const cashPanel = $('payPanelCash');
    const transferPanel = $('payPanelTransfer');
    const qrisPanel = $('payPanelQris');
    const bonPanel = $('payPanelBon');

    if (cashPanel) cashPanel.classList.toggle('hidden', state.payMethod !== 'cash');
    if (transferPanel) transferPanel.classList.toggle('hidden', state.payMethod !== 'transfer');
    if (qrisPanel) qrisPanel.classList.toggle('hidden', state.payMethod !== 'qris');
    if (bonPanel) bonPanel.classList.toggle('hidden', state.payMethod !== 'bon');

    document.querySelectorAll('[data-pay-method]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-pay-method') === state.payMethod);
    });

    const changeBox = $('posChangeBox');
    const changeLabel = $('posChangeLabel');
    const changeValue = $('posChangeValue');
    const cashVal = state.cashReceived === '' ? NaN : Number(state.cashReceived);
    let cashInsufficient = false;

    if (state.payMethod === 'cash' && changeBox && changeLabel && changeValue) {
      changeBox.classList.remove('bg-emerald-50', 'bg-rose-50');
      changeLabel.classList.remove('text-emerald-900', 'text-rose-800');
      changeValue.classList.remove('text-emerald-700', 'text-rose-700');

      if (!s.lines.length || isNaN(cashVal)) {
        changeBox.classList.add('bg-emerald-50');
        changeLabel.classList.add('text-emerald-900');
        changeValue.classList.add('text-emerald-700');
        changeLabel.textContent = 'Kembalian';
        changeValue.textContent = 'Rp 0';
      } else if (cashVal < s.grandTotal) {
        cashInsufficient = true;
        changeBox.classList.add('bg-rose-50');
        changeLabel.classList.add('text-rose-800');
        changeValue.classList.add('text-rose-700');
        changeLabel.textContent = 'Uang Kurang';
        changeValue.textContent = U.rupiah(s.grandTotal - cashVal);
      } else {
        changeBox.classList.add('bg-emerald-50');
        changeLabel.classList.add('text-emerald-900');
        changeValue.classList.add('text-emerald-700');
        changeLabel.textContent = 'Kembalian';
        changeValue.textContent = U.rupiah(cashVal - s.grandTotal);
      }
    }

    const submitBtn = $('posSubmitBtn');
    const submitLabel = $('posSubmitLabel');
    if (submitBtn) {
      const canSubmit = !state.isSubmitting && s.lines.length > 0 && !cashInsufficient;
      submitBtn.disabled = !canSubmit;
    }
    if (submitLabel) {
      submitLabel.textContent = state.isSubmitting ? 'Menyimpan Transaksi...' : 'Proses & Simpan Transaksi (F9)';
    }

    const hasReceipt = !!state.lastReceipt;
    if ($('posPrintReceiptBtn')) $('posPrintReceiptBtn').disabled = !hasReceipt;
    if ($('posShareWaBtn')) $('posShareWaBtn').disabled = !hasReceipt;
  }

  /* ============================ ACTIONS ============================ */

  function addToCart(produkId) {
    const product = state.products.find(function (p) { return String(p.id) === String(produkId); });
    if (!product || !isSellable(product)) {
      U.toast('Produk sedang habis atau nonaktif.', 'warning');
      return;
    }
    const existing = state.cart.find(function (c) { return String(c.produk_id) === String(produkId); });
    if (existing) {
      if (existing.jumlah + 1 > product.stok) {
        U.toast('Stok tersisa hanya ' + product.stok + ' ' + product.satuan + '.', 'warning');
        return;
      }
      existing.jumlah += 1;
    } else {
      const initialQty = Math.min(product.stok, Math.max(1, product.min_order || 1));
      state.cart.push({ produk_id: product.id, jumlah: initialQty });
    }
    renderProducts();
    renderCartAndTotals();
  }

  function setCartQty(produkId, nextQty) {
    const product = state.products.find(function (p) { return String(p.id) === String(produkId); });
    const qty = Math.floor(Number(nextQty || 0));
    if (qty <= 0) {
      state.cart = state.cart.filter(function (c) { return String(c.produk_id) !== String(produkId); });
    } else if (product && qty > product.stok) {
      U.toast('Jumlah melebihi stok (' + product.stok + ').', 'warning');
      const found = state.cart.find(function (c) { return String(c.produk_id) === String(produkId); });
      if (found) found.jumlah = product.stok;
    } else {
      const found = state.cart.find(function (c) { return String(c.produk_id) === String(produkId); });
      if (found) found.jumlah = qty;
    }
    renderProducts();
    renderCartAndTotals();
  }

  function resetTransaction(keepReceipt) {
    state.cart = [];
    state.selectedCustomerId = '';
    state.customerName = '';
    state.customerPhone = '';
    state.priceTier = 'normal';
    state.promoCodeInput = '';
    state.appliedPromo = null;
    state.payMethod = 'cash';
    state.cashReceived = '';
    state.bonDueDate = '';
    state.orderNote = '';
    if (!keepReceipt) state.lastReceipt = null;

    if ($('posCustomerSelect')) $('posCustomerSelect').value = '';
    if ($('posCustomerName')) $('posCustomerName').value = '';
    if ($('posCustomerPhone')) $('posCustomerPhone').value = '';
    if ($('posPromoCode')) $('posPromoCode').value = '';
    if ($('posCashReceived')) $('posCashReceived').value = '';
    if ($('posBonDueDate')) $('posBonDueDate').value = '';
    if ($('posOrderNote')) $('posOrderNote').value = '';

    syncTierButtons();
    renderProducts();
    renderCartAndTotals();
  }

  function syncTierButtons() {
    document.querySelectorAll('[data-tier]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tier') === state.priceTier);
    });
  }

  function applyPromoCode() {
    const code = String(($('posPromoCode') && $('posPromoCode').value) || '').trim().toUpperCase();
    if (!code) {
      U.toast('Masukkan kode promo terlebih dahulu.', 'warning');
      return;
    }
    const summary = computeCartSummary();
    const check = R.validatePromoCode({
      kode: code,
      daftar: state.kodePromo,
      subtotal_setelah_promo: summary.subtotalEfektif,
      now: new Date()
    });
    if (!check.ok) {
      state.appliedPromo = null;
      U.toast(check.alasan, 'error', 'Kode Promo Tidak Berlaku');
      renderCartAndTotals();
      return;
    }
    state.appliedPromo = check.kode_promo;
    U.toast('Kode promo ' + check.kode_promo.kode + ' diterapkan!', 'success');
    renderCartAndTotals();
  }

  function clearPromoCode() {
    state.appliedPromo = null;
    state.promoCodeInput = '';
    if ($('posPromoCode')) $('posPromoCode').value = '';
    renderCartAndTotals();
  }

  /* ============================ STRUK & CETAK ============================ */

  function paymentMethodLabel(method, bank) {
    if (method === 'cash') return 'Tunai (Cash)';
    if (method === 'qris') return 'QRIS';
    if (method === 'transfer') return 'Transfer ' + (bank || 'Bank');
    if (method === 'bon') return 'Kasbon / Bon';
    return String(method || '-').toUpperCase();
  }

  function buildReceiptHtml(receipt) {
    const store = CFG.STORE || {};
    const paperClass = state.paperWidth === 80 ? 'paper-80' : 'paper-58';
    const itemsHtml = (receipt.items || []).map(function (it) {
      return '<div style="margin-bottom:5px;">' +
        '<div style="font-weight:700;">' + U.escape(it.nama_produk) + '</div>' +
        '<div style="display:flex;justify-content:space-between;gap:8px;">' +
          '<span>' + U.escape(it.jumlah) + ' x ' + U.rupiah(it.harga_satuan) + '</span>' +
          '<span style="font-weight:700;">' + U.rupiah(it.subtotal) + '</span>' +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="receipt-sheet ' + paperClass + '">' +
      '<div style="text-align:center;">' +
        '<img src="' + LOGO_PATH + '" onerror="this.onerror=null;this.src=\'' + PLACEHOLDER_PATH + '\';" alt="Logo" width="44" height="44" style="width:44px;height:44px;object-fit:cover;border-radius:8px;margin:0 auto 4px;display:block;">' +
        '<div style="font-weight:800;font-size:1.05em;">' + U.escape(store.nama || 'Warung Grosir Bhakti Karya') + '</div>' +
        '<div>' + U.escape(store.alamat || 'Cilangkap, Tapos, Kota Depok') + '</div>' +
        (store.telepon ? '<div>Telp/WA: ' + U.escape(store.telepon) + '</div>' : '') +
      '</div>' +
      '<div class="receipt-divider"></div>' +
      '<div style="display:flex;justify-content:space-between;"><span>Nota</span><strong>' + U.escape(receipt.nota_id) + '</strong></div>' +
      '<div style="display:flex;justify-content:space-between;"><span>Tanggal</span><span>' + U.escape(U.formatDateTime(receipt.tanggal)) + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;"><span>Pelanggan</span><span>' + U.escape(receipt.customer_name) + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;"><span>Bayar</span><span>' + U.escape(paymentMethodLabel(receipt.pay_method, receipt.bank)) + '</span></div>' +
      (receipt.offline_pending ? '<div style="text-align:center;margin-top:3px;font-weight:800;">[TERSIMPAN OFFLINE]</div>' : '') +
      '<div class="receipt-divider"></div>' +
      itemsHtml +
      '<div class="receipt-divider"></div>' +
      '<div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>' + U.rupiah(receipt.subtotal) + '</span></div>' +
      (receipt.discount > 0 ? '<div style="display:flex;justify-content:space-between;"><span>Diskon</span><span>-' + U.rupiah(receipt.discount) + '</span></div>' : '') +
      '<div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.1em;margin-top:3px;"><span>TOTAL</span><span>' + U.rupiah(receipt.grand_total) + '</span></div>' +
      (receipt.pay_method === 'cash'
        ? '<div style="display:flex;justify-content:space-between;"><span>Tunai</span><span>' + U.rupiah(receipt.cash_received) + '</span></div>' +
          '<div style="display:flex;justify-content:space-between;font-weight:700;"><span>Kembalian</span><span>' + U.rupiah(receipt.change) + '</span></div>'
        : '') +
      (receipt.pay_method === 'bon'
        ? '<div style="margin-top:4px;font-weight:700;">Status: KASBON / BON' + (receipt.bon_due_date ? ' (Tempo: ' + U.escape(receipt.bon_due_date) + ')' : '') + '</div>'
        : '') +
      '<div class="receipt-divider"></div>' +
      '<div style="text-align:center;">Terima kasih telah berbelanja!<br>Simpan struk ini sebagai bukti transaksi.</div>' +
    '</div>';
  }

  function syncReceiptPreview() {
    if (!state.lastReceipt) return;
    const html = buildReceiptHtml(state.lastReceipt);
    const mount = $('receiptPreviewMount');
    const printSec = $('receiptPrintArea');
    if (mount) mount.innerHTML = html;
    if (printSec) printSec.innerHTML = html;
    document.querySelectorAll('[data-paper-width]').forEach(function (btn) {
      btn.classList.toggle('active', Number(btn.getAttribute('data-paper-width')) === state.paperWidth);
    });
  }

  function openReceiptModal() {
    if (!state.lastReceipt) return;
    syncReceiptPreview();
    if ($('receiptModalSub')) {
      $('receiptModalSub').textContent = 'Nota ' + state.lastReceipt.nota_id + ' · ' + U.rupiah(state.lastReceipt.grand_total);
    }
    U.openModal('receiptModal');
  }

  function printReceiptNow() {
    if (!state.lastReceipt) {
      U.toast('Belum ada transaksi untuk dicetak.', 'warning');
      return;
    }
    syncReceiptPreview();
    document.body.setAttribute('data-print-mode', 'receipt');
    window.print();
  }

  function printCatalogNow() {
    const body = $('catalogPrintBody');
    const dateEl = $('catalogPrintDate');
    if (dateEl) dateEl.textContent = 'Dicetak: ' + U.formatDateTime(new Date().toISOString());
    if (body) {
      const rows = filteredProducts();
      const groups = {};
      rows.forEach(function (p) {
        const key = p.kategori_id || 'lain';
        if (!groups[key]) groups[key] = { nama: p.nama_kategori || 'Lainnya', items: [] };
        groups[key].items.push(p);
      });
      const order = state.categories.map(function (c) { return String(c.id); });
      const keys = Object.keys(groups).sort(function (a, b) {
        const ai = order.indexOf(a);
        const bi = order.indexOf(b);
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      });

      body.innerHTML = keys.map(function (key) {
        const group = groups[key];
        return '<tr class="price-category-row"><td colspan="3">' + U.escape(group.nama) + '</td></tr>' +
          group.items.map(function (p) {
            const out = !isSellable(p);
            return '<tr class="' + (out ? 'opacity-60' : '') + '">' +
              '<td><span class="font-bold text-slate-900">' + U.escape(p.nama_produk) + '</span>' +
                (out ? ' <span class="badge badge-rose ml-1">Habis</span>' : '') +
              '</td>' +
              '<td>' + U.escape(p.satuan || 'pcs') + '</td>' +
              '<td class="text-right">' +
                (p.harga_coret > p.harga_efektif ? '<span class="line-through text-slate-400 mr-1">' + U.rupiah(p.harga_coret) + '</span>' : '') +
                '<span class="font-extrabold">' + U.rupiah(p.harga_efektif) + '</span>' +
              '</td>' +
            '</tr>';
          }).join('');
      }).join('');
    }
    document.body.setAttribute('data-print-mode', 'catalog');
    window.print();
  }

  function shareReceiptWhatsapp() {
    if (!state.lastReceipt) {
      U.toast('Belum ada struk transaksi untuk dikirim.', 'warning');
      return;
    }
    const r = state.lastReceipt;
    const store = CFG.STORE || {};
    const linesText = (r.items || []).map(function (it) {
      return '- ' + it.nama_produk + ' (' + it.jumlah + ' ' + (it.satuan || 'pcs') + ') = ' + U.rupiah(it.subtotal);
    }).join('\n');

    const text = '*' + (store.nama || 'Warung Grosir Bhakti Karya') + '*\n' +
      'Nota: ' + r.nota_id + '\n' +
      'Tanggal: ' + U.formatDateTime(r.tanggal) + '\n' +
      'Pelanggan: ' + r.customer_name + '\n' +
      'Metode: ' + paymentMethodLabel(r.pay_method, r.bank) + '\n\n' +
      '*Rincian Belanja:*\n' + linesText + '\n\n' +
      'Subtotal: ' + U.rupiah(r.subtotal) + '\n' +
      (r.discount > 0 ? 'Diskon: -' + U.rupiah(r.discount) + '\n' : '') +
      '*Total Bayar: ' + U.rupiah(r.grand_total) + '*' +
      (r.pay_method === 'cash' ? '\nTunai: ' + U.rupiah(r.cash_received) + '\nKembalian: ' + U.rupiah(r.change) : '') +
      '\n\nTerima kasih telah berbelanja di Warung Grosir Bhakti Karya!';

    const phone = r.customer_phone || '';
    window.open(R.whatsappLink(phone, text), '_blank', 'noopener');
  }

  /* ============================ SUBMIT TRANSAKSI ============================ */

  async function processCheckout() {
    const summary = computeCartSummary();
    if (!summary.lines.length) {
      U.toast('Tambahkan barang ke keranjang terlebih dahulu.', 'warning');
      return;
    }

    const pickedCustomer = state.customers.find(function (c) {
      return String(c.id) === String(state.selectedCustomerId);
    });
    const customerName = String((state.customerName || (pickedCustomer && pickedCustomer.nama_lengkap) || 'Pelanggan Umum')).trim();
    const customerPhone = U.normalizePhone(state.customerPhone || (pickedCustomer && pickedCustomer.telepon) || '');

    if (state.payMethod === 'bon' && !pickedCustomer && (!customerName || customerName === 'Pelanggan Umum' || !U.phoneOk(customerPhone))) {
      U.toast('Untuk transaksi Kasbon/Bon, pilih pelanggan terdaftar atau isi Nama & No. WhatsApp yang valid.', 'warning', 'Data Pelanggan Diperlukan');
      if ($('posCustomerName')) $('posCustomerName').focus();
      return;
    }

    let cashReceived = summary.grandTotal;
    let changeAmount = 0;
    if (state.payMethod === 'cash') {
      if (state.cashReceived === '' || isNaN(Number(state.cashReceived))) {
        cashReceived = summary.grandTotal;
      } else {
        cashReceived = Number(state.cashReceived);
      }
      if (cashReceived < summary.grandTotal) {
        U.toast('Uang tunai yang diterima masih kurang dari Grand Total.', 'error', 'Pembayaran Kurang');
        if ($('posCashReceived')) $('posCashReceived').focus();
        return;
      }
      changeAmount = cashReceived - summary.grandTotal;
    }

    const mappedMethod = state.payMethod === 'cash' || state.payMethod === 'bon' ? 'cod' : state.payMethod;
    const noteParts = [];
    if (state.orderNote) noteParts.push(state.orderNote.trim());
    if (state.payMethod === 'cash') noteParts.push('[POS Tunai: ' + U.rupiah(cashReceived) + ', Kembali: ' + U.rupiah(changeAmount) + ']');
    if (state.payMethod === 'bon') noteParts.push('[POS Kasbon/Bon]');
    if (state.priceTier === 'warung') noteParts.push('[Harga Reseller]');

    const requestId = 'KASIR-' + Date.now().toString(36).toUpperCase();
    const payload = {
      request_id: requestId,
      pelanggan: {
        nama_lengkap: customerName,
        telepon: customerPhone,
        tipe: state.priceTier === 'warung' ? 'warung' : 'umum'
      },
      metode_bayar: mappedMethod,
      bank_pilihan: state.payMethod === 'transfer' ? state.bankChoice : '',
      kode_promo: summary.promoDiscount > 0 && state.appliedPromo ? state.appliedPromo.kode : '',
      catatan: noteParts.join(' '),
      items: summary.lines.map(function (l) {
        return { produk_id: l.produk_id, jumlah: l.jumlah };
      })
    };

    state.isSubmitting = true;
    updatePaymentCalculator(summary);

    let savedOrder = null;
    let savedOffline = false;

    try {
      if (state.offlineMode) {
        throw new Error('OFFLINE_MODE');
      }
      savedOrder = await API.kasirCheckout(payload);

      if (state.payMethod === 'bon') {
        const customerId = (pickedCustomer && pickedCustomer.id) || (savedOrder && savedOrder.pelanggan && savedOrder.pelanggan.id) || '';
        if (customerId) {
          await API.createBon({
            pelanggan_id: customerId,
            nota_id: savedOrder.nota_id,
            total: summary.grandTotal,
            jatuh_tempo: state.bonDueDate || '',
            keterangan: 'Kasbon POS ' + savedOrder.nota_id + (state.orderNote ? ' · ' + state.orderNote : '')
          });
        }
      }
    } catch (err) {
      if (W.MockDB && (state.offlineMode || err.message === 'OFFLINE_MODE' || /jaringan|network|timeout|fetch|terhubung/i.test(String(err.message || '')))) {
        state.offlineMode = true;
        setConnectionStatus('offline', 'Mode Offline');
        savedOrder = await W.MockDB.kasirCheckout(payload);
        if (state.payMethod === 'bon') {
          const cid = (pickedCustomer && pickedCustomer.id) || (savedOrder && savedOrder.pelanggan && savedOrder.pelanggan.id) || '';
          if (cid) {
            await W.MockDB.createBon({
              pelanggan_id: cid,
              nota_id: savedOrder.nota_id,
              total: summary.grandTotal,
              jatuh_tempo: state.bonDueDate || '',
              keterangan: 'Kasbon POS Offline ' + savedOrder.nota_id
            });
          }
        }
        if (!API.isDemo()) {
          const q = getOfflineQueue();
          q.push({
            payload: payload,
            is_bon: state.payMethod === 'bon',
            bon_due_date: state.bonDueDate || '',
            created_at: new Date().toISOString()
          });
          saveOfflineQueue(q);
          savedOffline = true;
        }
      } else {
        state.isSubmitting = false;
        updatePaymentCalculator(summary);
        U.toast(err.message || 'Gagal memproses transaksi.', 'error', 'Transaksi Gagal');
        return;
      }
    }

    // Perbarui stok lokal & kuota promo
    summary.lines.forEach(function (line) {
      const prod = state.products.find(function (p) { return String(p.id) === String(line.produk_id); });
      if (prod) prod.stok = Math.max(0, R.num(prod.stok) - line.jumlah);
    });
    if (summary.promoDiscount > 0 && state.appliedPromo) {
      state.appliedPromo.terpakai = R.num(state.appliedPromo.terpakai) + 1;
    }

    state.lastReceipt = {
      nota_id: (savedOrder && savedOrder.nota_id) || requestId,
      tanggal: (savedOrder && savedOrder.tanggal) || new Date().toISOString(),
      customer_name: customerName,
      customer_phone: customerPhone,
      pay_method: state.payMethod,
      bank: state.bankChoice,
      cash_received: cashReceived,
      change: changeAmount,
      bon_due_date: state.bonDueDate,
      items: summary.lines,
      subtotal: summary.subtotalNormal,
      discount: summary.totalDiscount,
      grand_total: summary.grandTotal,
      offline_pending: savedOffline
    };

    state.isSubmitting = false;
    resetTransaction(true);
    openReceiptModal();
    U.toast(
      savedOffline ? 'Disimpan ke antrean offline (' + state.lastReceipt.nota_id + ').' : 'Transaksi ' + state.lastReceipt.nota_id + ' berhasil disimpan!',
      savedOffline ? 'warning' : 'success'
    );
  }

  async function syncOfflineQueue() {
    const queue = getOfflineQueue();
    if (!queue.length) return;
    if (API.isDemo()) {
      U.toast('Sinkronisasi ke spreadsheet hanya tersedia saat mode Live (tanpa ?demo=1).', 'info');
      return;
    }
    setConnectionStatus('loading', 'Menyinkronkan...');
    const remaining = [];
    let synced = 0;

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      try {
        const order = await API.kasirCheckout(item.payload);
        if (item.is_bon && order && order.pelanggan && order.pelanggan.id) {
          await API.createBon({
            pelanggan_id: order.pelanggan.id,
            nota_id: order.nota_id,
            total: order.total_bayar,
            jatuh_tempo: item.bon_due_date || '',
            keterangan: 'Kasbon POS (Sinkron Offline) ' + order.nota_id
          });
        }
        synced += 1;
      } catch (err) {
        remaining.push(item);
      }
    }

    saveOfflineQueue(remaining);
    if (remaining.length === 0) {
      state.offlineMode = false;
      U.toast(synced + ' transaksi offline berhasil disinkronkan ke Google Sheets.', 'success');
      await loadData();
    } else {
      setConnectionStatus('offline', 'Mode Offline');
      U.toast(synced + ' tersinkron, ' + remaining.length + ' masih tertunda.', 'warning');
    }
  }

  /* ============================ LOAD DATA ============================ */

  function applyDataset(bootstrapData, adminData) {
    const rawCats = (adminData && adminData.kategori) || (bootstrapData && bootstrapData.kategori) || [];
    state.categories = normalizeCategories(rawCats);
    const catMap = {};
    state.categories.forEach(function (c) { catMap[String(c.id)] = c; });

    const rawProducts = (adminData && adminData.produk) || (bootstrapData && bootstrapData.produk) || [];
    state.products = rawProducts.map(function (p) { return normalizeProduct(p, catMap); });

    state.promos = (adminData && adminData.promo) || (bootstrapData && bootstrapData.promo) || [];
    state.kodePromo = (adminData && adminData.kode_promo) || (bootstrapData && bootstrapData.kode_promo) || [];
    state.customers = (adminData && adminData.pelanggan) || [];
    state.settings = R.mergeSettings(Object.assign({}, CFG.SETTINGS, (adminData && adminData.pengaturan) || (bootstrapData && bootstrapData.pengaturan) || {}));
    state.meta = (adminData && adminData.meta) || (bootstrapData && bootstrapData.meta) || {};
  }

  async function loadData() {
    const loading = $('posLoadingState');
    if (loading && !state.products.length) loading.classList.remove('hidden');
    setConnectionStatus('loading', 'Menghubungkan...');

    let bootstrapData = null;
    let adminData = null;

    try {
      bootstrapData = await API.bootstrap();
      if (CFG.ADMIN_KEY) {
        try {
          adminData = await API.adminData();
        } catch (adminErr) {
          adminData = null;
        }
      }

      state.offlineMode = false;
      state.isDemoSession = API.isDemo();
      applyDataset(bootstrapData, adminData);
      writeStorage(CACHE_KEY, { bootstrap: bootstrapData, admin: adminData, saved_at: new Date().toISOString() });

      setConnectionStatus(
        'online',
        state.isDemoSession ? 'Online (Mode Demo Lokal)' : 'Online - Tersinkron'
      );
    } catch (err) {
      state.offlineMode = true;
      const cached = readStorage(CACHE_KEY, null);
      if (cached && cached.bootstrap) {
        applyDataset(cached.bootstrap, cached.admin);
      } else if (W.MockDB) {
        bootstrapData = await W.MockDB.bootstrap();
        adminData = await W.MockDB.adminData();
        applyDataset(bootstrapData, adminData);
      }
      setConnectionStatus('offline', 'Mode Offline');
      U.toast('Koneksi ke server gagal. Aplikasi berjalan dalam Mode Offline lokal.', 'warning', 'Mode Offline Aktif');
    }

    if (loading) loading.classList.add('hidden');
    renderMeta();
    renderCategoryPills();
    renderCustomerOptions();
    renderBankOptions();
    renderProducts();
    renderCartAndTotals();
    renderQueueBadge();
    W.hydrateIcons(document);
  }

  /* ============================ MOBILE & EVENTS ============================ */

  function switchMobileTab(tab) {
    state.mobileTab = tab;
    const catPanel = $('kasirCatalogPanel');
    const cartPanel = $('kasirCartPanel');
    const tabCat = $('mobileTabCatalog');
    const tabCart = $('mobileTabCart');
    const bottomBar = $('mobileBottomBar');

    if (tab === 'cart') {
      if (catPanel) catPanel.classList.add('hidden', 'lg:block');
      if (cartPanel) cartPanel.classList.remove('hidden');
      if (tabCat) tabCat.classList.remove('active');
      if (tabCart) tabCart.classList.add('active');
      if (bottomBar) bottomBar.classList.add('hidden');
    } else {
      if (catPanel) catPanel.classList.remove('hidden');
      if (cartPanel) cartPanel.classList.add('hidden', 'lg:block');
      if (tabCat) tabCat.classList.add('active');
      if (tabCart) tabCart.classList.remove('active');
      if (bottomBar) bottomBar.classList.remove('hidden');
    }
  }

  function syncFontButtons() {
    const size = U.getFontScale();
    document.querySelectorAll('[data-font]').forEach(function (btn) {
      const active = Number(btn.getAttribute('data-font')) === size;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      const fontBtn = e.target.closest('[data-font]');
      if (fontBtn) {
        U.applyFontScale(Number(fontBtn.getAttribute('data-font')));
        syncFontButtons();
        return;
      }

      const catBtn = e.target.closest('[data-cat-id]');
      if (catBtn) {
        state.category = catBtn.getAttribute('data-cat-id') || 'semua';
        renderCategoryPills();
        renderProducts();
        return;
      }

      const viewBtn = e.target.closest('[data-view-mode]');
      if (viewBtn) {
        state.viewMode = viewBtn.getAttribute('data-view-mode') || 'grid';
        document.querySelectorAll('[data-view-mode]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-view-mode') === state.viewMode);
        });
        renderProducts();
        return;
      }

      const addBtn = e.target.closest('[data-add-product]');
      if (addBtn) {
        addToCart(addBtn.getAttribute('data-add-product'));
        return;
      }

      const stepBtn = e.target.closest('[data-step-qty]');
      if (stepBtn) {
        const id = stepBtn.getAttribute('data-line-id');
        const delta = Number(stepBtn.getAttribute('data-step-qty') || 0);
        setCartQty(id, cartQtyOf(id) + delta);
        return;
      }

      const removeBtn = e.target.closest('[data-remove-line]');
      if (removeBtn) {
        setCartQty(removeBtn.getAttribute('data-remove-line'), 0);
        return;
      }

      const tierBtn = e.target.closest('[data-tier]');
      if (tierBtn) {
        state.priceTier = tierBtn.getAttribute('data-tier') || 'normal';
        syncTierButtons();
        renderProducts();
        renderCartAndTotals();
        return;
      }

      const payBtn = e.target.closest('[data-pay-method]');
      if (payBtn) {
        state.payMethod = payBtn.getAttribute('data-pay-method') || 'cash';
        updatePaymentCalculator();
        return;
      }

      if (e.target.closest('[data-cash-exact]')) {
        const s = computeCartSummary();
        state.cashReceived = String(s.grandTotal);
        if ($('posCashReceived')) $('posCashReceived').value = state.cashReceived;
        updatePaymentCalculator(s);
        return;
      }

      const quickCash = e.target.closest('[data-cash-val]');
      if (quickCash) {
        state.cashReceived = String(quickCash.getAttribute('data-cash-val') || 0);
        if ($('posCashReceived')) $('posCashReceived').value = state.cashReceived;
        updatePaymentCalculator();
        return;
      }

      const mobTab = e.target.closest('[data-mobile-tab]');
      if (mobTab) {
        switchMobileTab(mobTab.getAttribute('data-mobile-tab'));
        return;
      }

      const paperBtn = e.target.closest('[data-paper-width]');
      if (paperBtn) {
        state.paperWidth = Number(paperBtn.getAttribute('data-paper-width')) === 80 ? 80 : 58;
        syncReceiptPreview();
      }
    });

    document.addEventListener('change', function (e) {
      const qtyInput = e.target.closest('[data-input-qty]');
      if (qtyInput) {
        setCartQty(qtyInput.getAttribute('data-input-qty'), qtyInput.value);
      }
    });

    const searchInput = $('posSearchInput');
    const searchClear = $('posSearchClear');
    if (searchInput) {
      searchInput.addEventListener('input', U.debounce(function () {
        state.search = searchInput.value || '';
        if (searchClear) searchClear.classList.toggle('hidden', !state.search);
        renderProducts();
      }, 120));
    }
    if (searchClear) {
      searchClear.addEventListener('click', function () {
        state.search = '';
        if (searchInput) {
          searchInput.value = '';
          searchInput.focus();
        }
        searchClear.classList.add('hidden');
        renderProducts();
      });
    }

    if ($('posResetFilterBtn')) {
      $('posResetFilterBtn').addEventListener('click', function () {
        state.search = '';
        state.category = 'semua';
        if (searchInput) searchInput.value = '';
        if (searchClear) searchClear.classList.add('hidden');
        renderCategoryPills();
        renderProducts();
      });
    }

    if ($('posCustomerSelect')) {
      $('posCustomerSelect').addEventListener('change', function (e) {
        const cid = e.target.value;
        state.selectedCustomerId = cid;
        const cust = state.customers.find(function (c) { return String(c.id) === String(cid); });
        if (cust) {
          state.customerName = cust.nama_lengkap || '';
          state.customerPhone = cust.telepon || '';
          state.priceTier = String(cust.tipe || '').toLowerCase() === 'warung' ? 'warung' : 'normal';
        } else {
          state.customerName = '';
          state.customerPhone = '';
          state.priceTier = 'normal';
        }
        if ($('posCustomerName')) $('posCustomerName').value = state.customerName;
        if ($('posCustomerPhone')) $('posCustomerPhone').value = state.customerPhone;
        syncTierButtons();
        renderProducts();
        renderCartAndTotals();
      });
    }

    if ($('posCustomerName')) {
      $('posCustomerName').addEventListener('input', function (e) {
        state.customerName = e.target.value;
      });
    }
    if ($('posCustomerPhone')) {
      $('posCustomerPhone').addEventListener('input', function (e) {
        state.customerPhone = e.target.value;
      });
    }
    if ($('posCashReceived')) {
      $('posCashReceived').addEventListener('input', function (e) {
        state.cashReceived = e.target.value;
        updatePaymentCalculator();
      });
    }
    if ($('posBankSelect')) {
      $('posBankSelect').addEventListener('change', function (e) {
        state.bankChoice = e.target.value;
        renderBankOptions();
      });
    }
    if ($('posBonDueDate')) {
      $('posBonDueDate').addEventListener('change', function (e) {
        state.bonDueDate = e.target.value;
      });
    }
    if ($('posOrderNote')) {
      $('posOrderNote').addEventListener('input', function (e) {
        state.orderNote = e.target.value;
      });
    }

    if ($('posApplyPromoBtn')) $('posApplyPromoBtn').addEventListener('click', applyPromoCode);
    if ($('posClearPromoBtn')) $('posClearPromoBtn').addEventListener('click', clearPromoCode);
    if ($('posPromoCode')) {
      $('posPromoCode').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyPromoCode();
        }
      });
    }

    if ($('resetOrderBtn')) {
      $('resetOrderBtn').addEventListener('click', function () {
        resetTransaction(false);
        U.toast('Keranjang dikosongkan. Siap untuk transaksi baru.', 'info');
      });
    }

    if ($('posSubmitBtn')) $('posSubmitBtn').addEventListener('click', processCheckout);
    if ($('posPrintReceiptBtn')) $('posPrintReceiptBtn').addEventListener('click', openReceiptModal);
    if ($('posShareWaBtn')) $('posShareWaBtn').addEventListener('click', shareReceiptWhatsapp);
    if ($('modalPrintReceiptBtn')) $('modalPrintReceiptBtn').addEventListener('click', printReceiptNow);
    if ($('modalShareWaBtn')) $('modalShareWaBtn').addEventListener('click', shareReceiptWhatsapp);
    if ($('modalNewTxBtn')) {
      $('modalNewTxBtn').addEventListener('click', function () {
        U.closeModal('receiptModal');
        if ($('posSearchInput')) $('posSearchInput').focus();
      });
    }

    if ($('printCatalogBtn')) $('printCatalogBtn').addEventListener('click', printCatalogNow);
    if ($('refreshCatalogBtn')) $('refreshCatalogBtn').addEventListener('click', loadData);
    if ($('syncQueueBtn')) $('syncQueueBtn').addEventListener('click', syncOfflineQueue);
    if ($('mobileGoCartBtn')) {
      $('mobileGoCartBtn').addEventListener('click', function () {
        switchMobileTab('cart');
      });
    }

    document.addEventListener('keydown', function (e) {
      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'F2' || (e.key === '/' && !typing)) {
        e.preventDefault();
        if (state.mobileTab !== 'catalog' && window.innerWidth < 1024) switchMobileTab('catalog');
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
        return;
      }

      if (e.key === 'F9') {
        e.preventDefault();
        const submitBtn = $('posSubmitBtn');
        if (submitBtn && !submitBtn.disabled) processCheckout();
        return;
      }

      if (e.key === 'Escape') {
        if (document.querySelector('[data-modal]:not(.hidden)')) return;
        if (searchInput && document.activeElement === searchInput && searchInput.value) {
          state.search = '';
          searchInput.value = '';
          if (searchClear) searchClear.classList.add('hidden');
          renderProducts();
        }
      }
    });

    window.addEventListener('online', function () {
      if (getOfflineQueue().length > 0) {
        U.toast('Koneksi kembali online. Klik "antrean offline" untuk sinkronisasi.', 'info');
      }
    });
  }

  function init() {
    U.initFontScale();
    U.initUI();
    syncFontButtons();
    bindEvents();
    renderMeta();
    loadData().then(function () {
      const searchInput = $('posSearchInput');
      if (searchInput && window.innerWidth >= 1024) {
        try { searchInput.focus(); } catch (e) {}
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.WGK = window.WGK || {});
