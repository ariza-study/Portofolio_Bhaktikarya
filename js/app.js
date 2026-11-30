/* ==========================================================================
   Storefront — Warung Grosir Bhakti Karya
   ========================================================================== */
(function (W) {
  'use strict';

  const C = W.CONFIG;
  const U = W.U;
  const API = W.API;
  const $ = function (id) { return document.getElementById(id); };

  function defaultProfile() {
    return {
      id: '', nama_lengkap: '', telepon: '', alamat: '',
      kelurahan: C.STORE.kelurahan, kecamatan: C.STORE.kecamatan,
      poin: 0, total_belanja: 0, created_at: ''
    };
  }

  const state = {
    products: [],
    categories: [],
    cart: U.storage.get(C.CART_KEY, []) || [],
    profile: Object.assign(defaultProfile(), U.storage.get(C.PROFILE_KEY, {}) || {}),
    localOrders: U.storage.get(C.ORDERS_KEY, []) || [],
    serverOrders: [],
    query: '',
    category: 'all',
    sort: 'populer',
    detailProduct: null,
    detailQty: 1,
    currentTrack: '',
    currentTrackData: null,
    lastOrder: null,
    refreshing: false,
    submitting: false,
    bootstrapped: false,
    trackTimer: null
  };

  /* ------------------------------- Init --------------------------------- */
  function init() {
    U.initUI();
    bindEvents();
    bindImageFallback();
    $('yearNow').textContent = new Date().getFullYear();
    $('footerMode').textContent = C.DEMO_MODE ? 'Demo' : 'Live';
    updateProfileBadges();
    updateCartUI();
    fillProfileForm();
    if (location.hash) setActiveNav(location.hash.replace('#', ''));
    refreshCatalog(false, true);
    loadProfileFromServer(false);

    setInterval(function () {
      if (document.visibilityState === 'visible') refreshCatalog(true);
    }, C.POLL_INTERVAL);

    setInterval(function () {
      if (state.currentTrack && document.visibilityState === 'visible') pollTracking();
    }, C.TRACK_POLL_INTERVAL);

    const params = new URLSearchParams(location.search);
    const nota = params.get('nota');
    if (nota) {
      $('trackNota').value = nota;
      setTimeout(function () { trackByNota(nota); }, 400);
    }

    if (C.DEMO_MODE) {
      setTimeout(function () {
        U.toast('Mode demo aktif. Data tersimpan di browser ini. Hubungkan API_URL untuk memakai Google Sheets.', 'info', 'Selamat datang');
      }, 900);
    }
    window.addEventListener('scroll', U.debounce(updateScrollSpy, 120), { passive: true });
  }

  function bindImageFallback() {
    document.addEventListener('error', function (e) {
      const el = e.target;
      if (el && el.tagName === 'IMG' && el.src.indexOf('placeholder.svg') === -1) {
        el.src = 'img/placeholder.svg';
      }
    }, true);
  }

  function bindEvents() {
    const searchInput = $('searchInput');
    const searchMobile = $('searchInputMobile');
    const onSearch = U.debounce(function (value) {
      state.query = String(value || '').trim();
      if (searchInput.value !== value) searchInput.value = value;
      if (searchMobile.value !== value) searchMobile.value = value;
      toggleClearButtons();
      renderProducts();
    }, 120);

    [searchInput, searchMobile].forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', function (e) { onSearch(e.target.value); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          scrollToSection('katalog');
        }
      });
    });
    ['clearSearch', 'clearSearchMobile'].forEach(function (id) {
      const btn = $(id);
      if (btn) btn.addEventListener('click', function () {
        searchInput.value = '';
        searchMobile.value = '';
        state.query = '';
        toggleClearButtons();
        renderProducts();
      });
    });

    $('sortSelect').addEventListener('change', function (e) {
      state.sort = e.target.value;
      renderProducts();
    });

    $('categoryChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      state.category = btn.dataset.category;
      renderCategories();
      renderProducts();
    });

    $('productGrid').addEventListener('click', function (e) {
      const add = e.target.closest('[data-add]');
      if (add) {
        e.preventDefault();
        e.stopPropagation();
        addToCart(add.dataset.add, 1);
        return;
      }
      const detail = e.target.closest('[data-detail]');
      if (detail) {
        openProduct(detail.dataset.detail);
        return;
      }
      if (e.target.closest('[data-retry-catalog]')) refreshCatalog(false, true);
    });

    document.addEventListener('click', function (e) {
      const jump = e.target.closest('[data-jump-cat]');
      if (jump) {
        state.category = jump.dataset.jumpCat;
        state.query = '';
        searchInput.value = '';
        searchMobile.value = '';
        toggleClearButtons();
        renderCategories();
        renderProducts();
        scrollToSection('katalog');
      }
      if (e.target.closest('[data-retry-catalog]')) refreshCatalog(false, true);
    });

    $('resetFilter').addEventListener('click', function () {
      state.category = 'all';
      state.query = '';
      searchInput.value = '';
      searchMobile.value = '';
      toggleClearButtons();
      renderCategories();
      renderProducts();
    });

    ['cartButton', 'mobileCartButton'].forEach(function (id) {
      $(id).addEventListener('click', openCart);
    });
    ['profileButton', 'mobileProfileButton', 'mobileProfileNav', 'promoProfileBtn', 'footerProfileBtn', 'openProfileOrdersBtn'].forEach(function (id) {
      const el = $(id);
      if (el) el.addEventListener('click', openProfile);
    });

    $('cartItems').addEventListener('click', function (e) {
      const row = e.target.closest('[data-cart-id]');
      if (!row) return;
      const id = row.dataset.cartId;
      if (e.target.closest('[data-cart-plus]')) changeCartQty(id, 1);
      if (e.target.closest('[data-cart-minus]')) changeCartQty(id, -1);
      if (e.target.closest('[data-cart-remove]')) removeCartItem(id);
    });
    $('checkoutButton').addEventListener('click', openCheckout);

    $('checkoutForm').addEventListener('change', function (e) {
      if (e.target.name === 'metode_kirim' || e.target.name === 'metode_bayar') updateCheckoutTotals();
    });
    $('checkoutForm').addEventListener('submit', submitCheckout);

    $('productModalBody').addEventListener('click', function (e) {
      if (e.target.closest('[data-detail-plus]')) setDetailQty(state.detailQty + 1);
      if (e.target.closest('[data-detail-minus]')) setDetailQty(state.detailQty - 1);
      if (e.target.closest('[data-detail-add]')) {
        if (state.detailProduct) {
          addToCart(state.detailProduct.id, state.detailQty);
          U.closeModal('productModal');
        }
      }
    });
    $('productModalBody').addEventListener('change', function (e) {
      if (e.target.id === 'detailQty') setDetailQty(e.target.value);
    });

    $('trackForm').addEventListener('submit', function (e) {
      e.preventDefault();
      trackByNota($('trackNota').value);
    });
    $('trackResult').addEventListener('click', function (e) {
      if (e.target.closest('[data-track-retry]')) trackByNota($('trackNota').value);
      if (e.target.closest('[data-copy-nota]')) U.copy(state.currentTrack);
      if (e.target.closest('[data-track-refresh]') && state.currentTrack) trackByNota(state.currentTrack, true);
    });

    $('successContent').addEventListener('click', function (e) {
      if (e.target.closest('[data-copy-nota]')) {
        U.copy(e.target.closest('[data-copy-nota]').dataset.copyNota);
      }
      if (e.target.closest('[data-track-success]')) {
        const nota = e.target.closest('[data-track-success]').dataset.trackSuccess;
        U.closeModal('successModal');
        scrollToSection('lacak');
        setTimeout(function () { trackByNota(nota); }, 250);
      }
    });

    $('profileForm').addEventListener('submit', saveProfile);
    $('profileOrders').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-track-order]');
      if (!btn) return;
      U.closeModal('profileModal');
      scrollToSection('lacak');
      setTimeout(function () { trackByNota(btn.dataset.trackOrder); }, 250);
    });
    $('refreshProfileOrders').addEventListener('click', function () { loadProfileFromServer(true); });

    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function () {
        const id = a.getAttribute('href').replace('#', '');
        if (id) setActiveNav(id);
      });
    });
  }

  /* ---------------------------- Catalog load ---------------------------- */
  async function refreshCatalog(silent, initial) {
    if (state.refreshing) return;
    state.refreshing = true;
    if (!state.bootstrapped) setSyncState('loading', 'Memuat stok...');
    try {
      const data = await API.bootstrap();
      state.products = (data.produk || []).map(function (p) {
        return Object.assign({}, p, {
          harga: Number(p.harga || 0),
          harga_beli: Number(p.harga_beli || 0),
          stok: Number(p.stok || 0),
          penjualan: Number(p.penjualan || 0),
          min_order: Number(p.min_order || 1)
        });
      });
      state.categories = data.kategori || [];
      state.bootstrapped = true;
      reconcileCart();
      renderCategories();
      renderProducts();
      updateCartUI();
      setSyncState('ok', 'Tersinkron ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      if (!silent && !initial) U.toast('Katalog dan stok berhasil diperbarui.', 'success');
    } catch (err) {
      setSyncState('error', 'Gagal sinkron');
      if (!state.bootstrapped) renderCatalogError(err.message);
      if (!silent) U.toast(err.message, 'error', 'Katalog gagal dimuat');
    } finally {
      state.refreshing = false;
    }
  }

  function reconcileCart() {
    const before = JSON.stringify(state.cart);
    state.cart = state.cart.reduce(function (list, item) {
      const p = state.products.find(function (x) { return x.id === item.produk_id; });
      if (!p || p.stok <= 0) return list;
      const qty = Math.min(Math.max(1, Number(item.jumlah || 1)), p.stok);
      list.push({ produk_id: item.produk_id, jumlah: qty });
      return list;
    }, []);
    if (JSON.stringify(state.cart) !== before) persistCart();
  }

  function persistCart() {
    U.storage.set(C.CART_KEY, state.cart);
  }

  function setSyncState(kind, text) {
    const dot = $('syncDot');
    const label = $('syncLabel');
    if (dot) {
      if (kind === 'ok') dot.style.background = '#10b981';
      else if (kind === 'loading') dot.style.background = '#f4a917';
      else dot.style.background = '#e11d48';
    }
    if (label) label.textContent = text;
  }

  function renderCatalogError(message) {
    $('productGrid').innerHTML =
      '<div class="col-span-full card p-10 text-center">' +
        '<div class="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 grid place-items-center">' + W.icon('wifi-off', 'w-6 h-6') + '</div>' +
        '<h3 class="font-display text-xl font-bold text-brand-950 mt-4">Katalog belum bisa dimuat</h3>' +
        '<p class="text-sm text-slate-500 mt-2 max-w-md mx-auto">' + U.escape(message || 'Periksa koneksi atau konfigurasi API.') + '</p>' +
        '<button type="button" data-retry-catalog class="btn btn-primary mt-5 mx-auto">' + W.icon('refresh', 'w-4 h-4') + ' Coba lagi</button>' +
      '</div>';
  }

  /* ----------------------------- Rendering ------------------------------ */
  function filteredProducts() {
    const q = state.query.toLowerCase();
    let list = state.products.filter(function (p) {
      if (state.category !== 'all' && p.kategori_id !== state.category) return false;
      if (!q) return true;
      const cat = (p.kategori_nama || '');
      return (p.nama_produk + ' ' + p.deskripsi + ' ' + cat).toLowerCase().indexOf(q) !== -1;
    });
    const sorts = {
      populer: function (a, b) { return Number(b.penjualan) - Number(a.penjualan); },
      termurah: function (a, b) { return Number(a.harga) - Number(b.harga); },
      termahal: function (a, b) { return Number(b.harga) - Number(a.harga); },
      stok: function (a, b) { return Number(b.stok) - Number(a.stok); },
      nama: function (a, b) { return String(a.nama_produk).localeCompare(String(b.nama_produk), 'id'); }
    };
    return list.sort(sorts[state.sort] || sorts.populer);
  }

  function badgeClass(label) {
    if (label === 'Combo Serbu') return 'badge-amber';
    if (label === 'Terlaris') return 'badge-rose';
    if (label === 'Stok Bulanan') return 'badge-sky';
    return 'badge-slate';
  }

  function stockBadge(stok) {
    if (Number(stok) <= 0) return '<span class="stock-pill stock-out">Stok habis</span>';
    if (Number(stok) <= C.LOW_STOCK) return '<span class="stock-pill stock-low">Sisa ' + U.number(stok) + '</span>';
    return '<span class="stock-pill stock-ok">Stok ' + U.number(stok) + '</span>';
  }

  function renderCategories() {
    const wrap = $('categoryChips');
    if (!wrap) return;
    const allCount = state.products.length;
    let html = '<button type="button" class="chip ' + (state.category === 'all' ? 'active' : '') + '" data-category="all">' +
      '<span data-icon="grid" data-icon-class="w-3.5 h-3.5"></span> Semua <span class="chip-count">' + allCount + '</span></button>';
    state.categories.forEach(function (cat) {
      const count = state.products.filter(function (p) { return p.kategori_id === cat.id; }).length;
      if (!count) return;
      html += '<button type="button" class="chip ' + (state.category === cat.id ? 'active' : '') + '" data-category="' + U.escape(cat.id) + '">' +
        '<span>' + U.escape(cat.ikon || '📦') + '</span> ' + U.escape(cat.nama_kategori) +
        ' <span class="chip-count">' + count + '</span></button>';
    });
    wrap.innerHTML = html;
    W.hydrateIcons(wrap);
  }

  function renderProducts() {
    const grid = $('productGrid');
    if (!grid || !state.bootstrapped) return;
    const list = filteredProducts();
    const empty = $('emptyProducts');
    $('productCount').innerHTML = list.length
      ? 'Menampilkan <strong class="text-brand-800">' + list.length + '</strong> produk' + (state.query ? ' untuk “<strong>' + U.escape(state.query) + '</strong>”' : '')
      : 'Tidak ada produk yang cocok';
    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');
    grid.innerHTML = list.map(productCard).join('');
    W.hydrateIcons(grid);
  }

  function productCard(p) {
    const badge = p.badge_status ? '<span class="badge ' + badgeClass(p.badge_status) + ' absolute left-3 top-3 z-10">' + U.escape(p.badge_status) + '</span>' : '';
    const soldOut = Number(p.stok) <= 0;
    return '<article class="product-card card overflow-hidden flex flex-col group">' +
      '<button type="button" data-detail="' + U.escape(p.id) + '" class="relative block overflow-hidden aspect-[4/3] bg-slate-100 text-left" aria-label="Lihat detail ' + U.escape(p.nama_produk) + '">' +
        '<img src="' + U.escape(U.safeImage(p.gambar)) + '" alt="' + U.escape(p.nama_produk) + '" class="product-img w-full h-full object-cover" loading="lazy">' +
        badge +
        '<span class="absolute right-3 top-3 z-10">' + stockBadge(p.stok) + '</span>' +
        '<div class="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>' +
      '</button>' +
      '<div class="p-3.5 md:p-4 flex flex-col flex-1">' +
        '<div class="flex items-center gap-1.5 text-[9px] md:text-[10px] font-extrabold uppercase tracking-wider text-brand-700/70">' +
          '<span>' + U.escape(p.kategori_nama || 'Grosir') + '</span><span class="w-0.5 h-0.5 bg-brand-300 rounded-full"></span><span class="text-slate-400">' + U.escape(p.satuan || 'pcs') + '</span>' +
        '</div>' +
        '<button type="button" data-detail="' + U.escape(p.id) + '" class="text-left mt-1.5">' +
          '<h3 class="text-[13px] md:text-sm font-extrabold text-brand-950 leading-snug line-clamp-2 hover:text-brand-700 transition">' + U.escape(p.nama_produk) + '</h3>' +
        '</button>' +
        '<p class="hidden md:block text-[10px] text-slate-400 leading-relaxed mt-1.5 line-clamp-2">' + U.escape(p.deskripsi || '') + '</p>' +
        '<div class="mt-auto pt-3 flex items-end justify-between gap-2">' +
          '<div class="min-w-0">' +
            '<p class="text-[9px] text-slate-400 font-semibold">Harga grosir</p>' +
            '<p class="font-display text-[17px] md:text-xl font-extrabold text-brand-800 leading-tight">' + U.rupiah(p.harga) + '</p>' +
            '<p class="text-[9px] md:text-[10px] text-slate-400 mt-0.5">/ ' + U.escape(p.satuan || 'pcs') + '</p>' +
          '</div>' +
          '<button type="button" data-add="' + U.escape(p.id) + '" ' + (soldOut ? 'disabled' : '') + ' class="flex-shrink-0 w-9 h-9 md:w-10 md:h-10 rounded-xl ' + (soldOut ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-brand-700 text-white hover:bg-brand-800 shadow-lg shadow-brand-900/15') + ' grid place-items-center transition" aria-label="Tambah ' + U.escape(p.nama_produk) + ' ke keranjang">' +
            W.icon(soldOut ? 'x' : 'plus', 'w-4 h-4') +
          '</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  /* ------------------------------- Cart -------------------------------- */
  function cartDetailed() {
    return state.cart.map(function (item) {
      const p = state.products.find(function (x) { return x.id === item.produk_id; });
      return p ? { produk: p, jumlah: Number(item.jumlah) } : null;
    }).filter(Boolean);
  }

  function addToCart(id, qty) {
    const p = state.products.find(function (x) { return x.id === id; });
    if (!p) return U.toast('Produk tidak ditemukan.', 'error');
    if (Number(p.stok) <= 0) return U.toast('Stok produk ini sedang habis.', 'warning');
    const addQty = Math.max(1, parseInt(qty, 10) || 1);
    const existing = state.cart.find(function (x) { return x.produk_id === id; });
    const current = existing ? Number(existing.jumlah) : 0;
    if (current + addQty > Number(p.stok)) {
      return U.toast('Stok tersisa ' + p.stok + ' ' + (p.satuan || 'pcs') + '. Jumlah di keranjang tidak bisa melebihi stok.', 'warning', 'Stok terbatas');
    }
    if (existing) existing.jumlah = current + addQty;
    else state.cart.push({ produk_id: id, jumlah: addQty });
    persistCart();
    updateCartUI();
    U.toast(p.nama_produk + ' ditambahkan ke keranjang.', 'success');
  }

  function changeCartQty(id, delta) {
    const item = state.cart.find(function (x) { return x.produk_id === id; });
    if (!item) return;
    const p = state.products.find(function (x) { return x.id === id; });
    const next = Number(item.jumlah) + delta;
    if (next <= 0) return removeCartItem(id);
    if (p && next > Number(p.stok)) {
      return U.toast('Stok tersisa hanya ' + p.stok + ' ' + (p.satuan || 'pcs') + '.', 'warning');
    }
    item.jumlah = next;
    persistCart();
    updateCartUI();
  }

  function removeCartItem(id) {
    const p = state.products.find(function (x) { return x.id === id; });
    state.cart = state.cart.filter(function (x) { return x.produk_id !== id; });
    persistCart();
    updateCartUI();
    if (p) U.toast(p.nama_produk + ' dihapus dari keranjang.', 'info');
  }

  function updateCartUI() {
    const count = U.cartCount(state.cart);
    ['cartCountBadge', 'mobileCartBadge'].forEach(function (id) {
      const el = $(id);
      if (el) {
        el.textContent = count;
        el.classList.toggle('hidden', count === 0);
      }
    });
    const details = cartDetailed();
    const subtotal = details.reduce(function (sum, d) { return sum + d.produk.harga * d.jumlah; }, 0);
    const itemCountEl = $('cartItemCount');
    if (itemCountEl) itemCountEl.textContent = count + ' item';

    const cartItems = $('cartItems');
    if (cartItems) {
      if (!details.length) {
        cartItems.innerHTML =
          '<div class="h-full min-h-[260px] grid place-items-center text-center p-5">' +
            '<div><div class="w-16 h-16 rounded-2xl bg-white border border-slate-100 text-slate-300 grid place-items-center mx-auto">' + W.icon('shopping-bag', 'w-7 h-7') + '</div>' +
            '<h3 class="font-display text-lg font-bold text-brand-950 mt-4">Keranjang masih kosong</h3>' +
            '<p class="text-xs text-slate-500 mt-1.5">Yuk, mulai penuhi kebutuhan grosir Anda.</p>' +
            '<button type="button" data-close-modal="cartDrawer" class="btn btn-outline mt-4 mx-auto">Lihat katalog</button></div>' +
          '</div>';
      } else {
        cartItems.innerHTML = details.map(function (d) {
          return '<div class="bg-white rounded-2xl border border-[#e8ece9] p-3 flex gap-3" data-cart-id="' + U.escape(d.produk.id) + '">' +
            '<img src="' + U.escape(U.safeImage(d.produk.gambar)) + '" alt="" class="w-16 h-16 rounded-xl object-cover bg-slate-100 flex-shrink-0">' +
            '<div class="flex-1 min-w-0">' +
              '<div class="flex items-start justify-between gap-2">' +
                '<div class="min-w-0"><p class="text-[11px] font-extrabold text-brand-950 line-clamp-2">' + U.escape(d.produk.nama_produk) + '</p>' +
                '<p class="text-[9px] text-slate-400 mt-0.5">' + U.escape(d.produk.satuan || 'pcs') + ' • stok ' + d.produk.stok + '</p></div>' +
                '<button type="button" data-cart-remove class="p-1 rounded-lg text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition flex-shrink-0" aria-label="Hapus">' + W.icon('trash', 'w-3.5 h-3.5') + '</button>' +
              '</div>' +
              '<div class="flex items-center justify-between gap-2 mt-2">' +
                '<span class="text-xs font-extrabold text-brand-800">' + U.rupiah(d.produk.harga * d.jumlah) + '</span>' +
                '<div class="flex items-center gap-1 bg-slate-50 rounded-lg p-0.5">' +
                  '<button type="button" data-cart-minus class="w-6 h-6 rounded-md bg-white border border-slate-200 grid place-items-center text-slate-600 hover:border-brand-400" aria-label="Kurangi">' + W.icon('minus', 'w-3 h-3') + '</button>' +
                  '<span class="w-6 text-center text-[11px] font-extrabold">' + d.jumlah + '</span>' +
                  '<button type="button" data-cart-plus class="w-6 h-6 rounded-md bg-white border border-slate-200 grid place-items-center text-slate-600 hover:border-brand-400" aria-label="Tambah">' + W.icon('plus', 'w-3 h-3') + '</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>';
        }).join('');
      }
      W.hydrateIcons(cartItems);
    }
    if ($('cartSubtotal')) $('cartSubtotal').textContent = U.rupiah(subtotal);
    if ($('cartTotal')) $('cartTotal').textContent = U.rupiah(subtotal);
    if ($('checkoutButton')) $('checkoutButton').disabled = !details.length;
  }

  function openCart() {
    updateCartUI();
    U.openModal('cartDrawer');
  }

  /* --------------------------- Product detail --------------------------- */
  function openProduct(id) {
    const p = state.products.find(function (x) { return x.id === id; });
    if (!p) return;
    state.detailProduct = p;
    state.detailQty = 1;
    const soldOut = Number(p.stok) <= 0;
    const badge = p.badge_status ? '<span class="badge ' + badgeClass(p.badge_status) + '">' + U.escape(p.badge_status) + '</span>' : '';
    $('productModalBody').innerHTML =
      '<div class="grid sm:grid-cols-2">' +
        '<div class="relative bg-slate-100 min-h-[260px] sm:min-h-[480px]">' +
          '<img src="' + U.escape(U.safeImage(p.gambar)) + '" alt="' + U.escape(p.nama_produk) + '" class="absolute inset-0 w-full h-full object-cover">' +
          '<div class="absolute left-4 top-4 flex gap-2">' + badge + stockBadge(p.stok) + '</div>' +
          '<button type="button" data-close-modal="productModal" class="sm:hidden absolute right-4 top-4 w-9 h-9 rounded-full bg-white/90 backdrop-blur grid place-items-center text-slate-700 shadow-lg" aria-label="Tutup">' + W.icon('x', 'w-4 h-4') + '</button>' +
        '</div>' +
        '<div class="relative p-5 sm:p-7 flex flex-col">' +
          '<button type="button" data-close-modal="productModal" class="hidden sm:grid absolute right-5 top-5 w-9 h-9 rounded-full bg-slate-50 hover:bg-slate-100 place-items-center text-slate-500" aria-label="Tutup">' + W.icon('x', 'w-4 h-4') + '</button>' +
          '<p class="text-[10px] font-extrabold uppercase tracking-widest text-brand-700">' + U.escape(p.kategori_nama || 'Grosir') + '</p>' +
          '<h2 id="productModalTitle" class="font-display text-2xl sm:text-3xl font-extrabold text-brand-950 mt-2 pr-8 leading-tight">' + U.escape(p.nama_produk) + '</h2>' +
          '<p class="text-xs text-slate-500 leading-relaxed mt-3">' + U.escape(p.deskripsi || 'Produk grosir pilihan Warung Bhakti Karya.') + '</p>' +
          '<div class="flex items-center gap-2 mt-4">' +
            '<div class="rating-stars text-amber-500">' + W.icon('star', 'w-3.5 h-3.5', { fill: true }) + W.icon('star', 'w-3.5 h-3.5', { fill: true }) + W.icon('star', 'w-3.5 h-3.5', { fill: true }) + W.icon('star', 'w-3.5 h-3.5', { fill: true }) + W.icon('star', 'w-3.5 h-3.5', { fill: true }) + '</div>' +
            '<span class="text-[10px] text-slate-400 font-semibold">4.9 • ' + U.number(p.penjualan || 0) + ' terjual</span>' +
          '</div>' +
          '<div class="mt-5 rounded-2xl bg-[#faf9f4] border border-[#eceae1] p-4">' +
            '<div class="flex items-end justify-between gap-3">' +
              '<div><p class="text-[10px] font-semibold text-slate-400">Harga grosir</p>' +
              '<p class="font-display text-3xl font-extrabold text-brand-800">' + U.rupiah(p.harga) + '</p>' +
              '<p class="text-[10px] text-slate-400">per ' + U.escape(p.satuan || 'pcs') + ' • min. ' + (p.min_order || 1) + ' pcs</p></div>' +
              '<span class="badge badge-emerald">' + W.icon('check-circle', 'w-3 h-3') + ' Tersedia</span>' +
            '</div>' +
            '<div class="mt-4 pt-3 border-t border-[#e7e3d9] flex items-center justify-between gap-3">' +
              '<div class="flex items-center gap-1.5">' +
                '<button type="button" data-detail-minus class="w-8 h-8 rounded-lg bg-white border border-slate-200 grid place-items-center hover:border-brand-400 text-slate-600" aria-label="Kurangi jumlah">' + W.icon('minus', 'w-3.5 h-3.5') + '</button>' +
                '<input id="detailQty" type="number" min="1" max="' + Math.max(1, p.stok) + '" value="1" class="input !w-14 !py-1.5 !px-1 text-center !text-xs font-extrabold">' +
                '<button type="button" data-detail-plus class="w-8 h-8 rounded-lg bg-white border border-slate-200 grid place-items-center hover:border-brand-400 text-slate-600" aria-label="Tambah jumlah">' + W.icon('plus', 'w-3.5 h-3.5') + '</button>' +
              '</div>' +
              '<div class="text-right"><p class="text-[9px] text-slate-400">Subtotal</p><p id="detailTotal" class="text-sm font-extrabold text-brand-950">' + U.rupiah(p.harga) + '</p></div>' +
            '</div>' +
          '</div>' +
          '<div class="grid grid-cols-3 gap-2 mt-4">' +
            '<div class="text-center rounded-xl bg-brand-50/70 p-2"><span class="block text-brand-700 mx-auto w-4 h-4">' + W.icon('shield', 'w-4 h-4') + '</span><p class="text-[8px] font-bold text-brand-800 mt-1">Stok real-time</p></div>' +
            '<div class="text-center rounded-xl bg-amber-50 p-2"><span class="block text-amber-600 mx-auto w-4 h-4">' + W.icon('truck', 'w-4 h-4') + '</span><p class="text-[8px] font-bold text-amber-800 mt-1">Kilat / COD</p></div>' +
            '<div class="text-center rounded-xl bg-violet-50 p-2"><span class="block text-violet-600 mx-auto w-4 h-4">' + W.icon('qr-code', 'w-4 h-4') + '</span><p class="text-[8px] font-bold text-violet-800 mt-1">QRIS</p></div>' +
          '</div>' +
          '<button type="button" data-detail-add ' + (soldOut ? 'disabled' : '') + ' class="btn btn-primary w-full btn-lg mt-4 ' + (soldOut ? 'opacity-50 cursor-not-allowed' : '') + '">' +
            W.icon(soldOut ? 'x' : 'cart', 'w-4 h-4') + (soldOut ? ' Stok Habis' : ' Tambah ke Keranjang') +
          '</button>' +
        '</div>' +
      '</div>';
    U.openModal('productModal');
    W.hydrateIcons($('productModalBody'));
  }

  function setDetailQty(qty) {
    if (!state.detailProduct) return;
    const max = Math.max(1, Number(state.detailProduct.stok || 1));
    const n = Math.min(max, Math.max(1, parseInt(qty, 10) || 1));
    state.detailQty = n;
    const input = $('detailQty');
    if (input) input.value = n;
    if ($('detailTotal')) $('detailTotal').textContent = U.rupiah(state.detailProduct.harga * n);
  }

  /* ------------------------------ Checkout ------------------------------ */
  function openCheckout() {
    const details = cartDetailed();
    if (!details.length) return U.toast('Keranjang masih kosong.', 'warning');
    U.closeModal('cartDrawer');
    const form = $('checkoutForm');
    form.elements['nama_lengkap'].value = state.profile.nama_lengkap || '';
    form.elements['telepon'].value = state.profile.telepon || '';
    form.elements['alamat'].value = state.profile.alamat || '';
    form.elements['kelurahan'].value = state.profile.kelurahan || C.STORE.kelurahan;
    form.elements['kecamatan'].value = state.profile.kecamatan || C.STORE.kecamatan;
    form.elements['catatan'].value = '';
    const kilat = form.querySelector('input[name="metode_kirim"][value="kilat"]');
    if (kilat) kilat.checked = true;
    const qris = form.querySelector('input[name="metode_bayar"][value="qris"]');
    if (qris) qris.checked = true;
    renderCheckoutSummary();
    updateCheckoutTotals();
    U.openModal('checkoutModal');
  }

  function checkoutTotals() {
    const details = cartDetailed();
    const subtotal = details.reduce(function (sum, d) { return sum + d.produk.harga * d.jumlah; }, 0);
    const form = $('checkoutForm');
    const deliveryEl = form && form.querySelector('input[name="metode_kirim"]:checked');
    const paymentEl = form && form.querySelector('input[name="metode_bayar"]:checked');
    const delivery = deliveryEl ? deliveryEl.value : 'kilat';
    const payment = paymentEl ? paymentEl.value : 'qris';
    let ongkir = 0;
    if (delivery === 'kilat' && subtotal < C.GRATIS_ONGKIR_MIN) ongkir = C.ONGKIR_KILAT;
    const total = subtotal + ongkir;
    return { details, subtotal, ongkir, total, delivery, payment, points: Math.floor(total / C.POIN_PER_RUPIAH) };
  }

  function renderCheckoutSummary() {
    const details = cartDetailed();
    $('checkoutSummary').innerHTML = details.map(function (d) {
      return '<div class="flex items-center gap-2.5">' +
        '<div class="relative flex-shrink-0"><img src="' + U.escape(U.safeImage(d.produk.gambar)) + '" alt="" class="w-10 h-10 rounded-lg object-cover bg-slate-100">' +
        '<span class="absolute -right-1.5 -top-1.5 min-w-4 h-4 px-1 rounded-full bg-brand-800 text-white text-[8px] font-extrabold grid place-items-center">' + d.jumlah + '</span></div>' +
        '<div class="flex-1 min-w-0"><p class="text-[10px] font-bold text-brand-950 line-clamp-1">' + U.escape(d.produk.nama_produk) + '</p>' +
        '<p class="text-[9px] text-slate-400">' + U.rupiah(d.produk.harga) + ' × ' + d.jumlah + '</p></div>' +
        '<span class="text-[10px] font-extrabold text-slate-700 flex-shrink-0">' + U.rupiah(d.produk.harga * d.jumlah) + '</span>' +
      '</div>';
    }).join('');
  }

  function updateCheckoutTotals() {
    if (!document.getElementById('checkoutForm')) return;
    const t = checkoutTotals();
    $('checkoutSubtotal').textContent = U.rupiah(t.subtotal);
    $('checkoutOngkir').innerHTML = t.ongkir ? U.rupiah(t.ongkir) : '<span class="text-emerald-600">Gratis</span>';
    $('checkoutTotal').textContent = U.rupiah(t.total);
    $('checkoutPoints').textContent = U.number(t.points) + ' poin';
  }

  async function submitCheckout(e) {
    e.preventDefault();
    if (state.submitting) return;
    const form = $('checkoutForm');
    if (!form.reportValidity()) return;
    const t = checkoutTotals();
    if (!t.details.length) return U.toast('Keranjang kosong.', 'warning');
    const fd = new FormData(form);
    const customer = {
      nama_lengkap: String(fd.get('nama_lengkap') || '').trim(),
      telepon: U.normalizePhone(fd.get('telepon')),
      alamat: String(fd.get('alamat') || '').trim(),
      kelurahan: String(fd.get('kelurahan') || '').trim(),
      kecamatan: String(fd.get('kecamatan') || '').trim(),
      kota: 'Kota Depok'
    };
    if (!customer.nama_lengkap || customer.telepon.length < 9 || !customer.alamat) {
      return U.toast('Lengkapi nama, nomor WhatsApp, dan alamat pengiriman.', 'warning');
    }
    const payload = {
      pelanggan: customer,
      items: state.cart.map(function (x) { return { produk_id: x.produk_id, jumlah: x.jumlah }; }),
      metode_kirim: fd.get('metode_kirim') || 'kilat',
      metode_bayar: fd.get('metode_bayar') || 'qris',
      catatan: String(fd.get('catatan') || '').trim()
    };
    const btn = $('checkoutSubmit');
    state.submitting = true;
    U.setLoading(btn, true, 'Membuat pesanan...');
    try {
      const result = await API.checkout(payload);
      state.profile = Object.assign({}, state.profile, {
        id: (result.pelanggan && result.pelanggan.id) || state.profile.id,
        nama_lengkap: customer.nama_lengkap,
        telepon: customer.telepon,
        alamat: customer.alamat,
        kelurahan: customer.kelurahan,
        kecamatan: customer.kecamatan,
        poin: result.pelanggan ? Number(result.pelanggan.poin || 0) : Number(state.profile.poin || 0) + Number(result.poin_didapat || 0),
        total_belanja: result.pelanggan ? Number(result.pelanggan.total_belanja || 0) : Number(state.profile.total_belanja || 0) + Number(result.total_bayar || 0),
        created_at: (result.pelanggan && result.pelanggan.created_at) || state.profile.created_at
      });
      saveProfileState();
      state.localOrders = [{
        nota_id: result.nota_id,
        tanggal: result.tanggal,
        total_bayar: result.total_bayar,
        status: 'Diterima',
        metode_bayar: result.metode_bayar,
        metode_kirim: result.metode_kirim,
        item_count: result.items ? result.items.reduce(function (s, it) { return s + it.jumlah; }, 0) : 0
      }].concat(state.localOrders.filter(function (o) { return o.nota_id !== result.nota_id; })).slice(0, 30);
      U.storage.set(C.ORDERS_KEY, state.localOrders);
      state.lastOrder = result;
      state.cart = [];
      persistCart();
      state.currentTrack = result.nota_id;
      $('trackNota').value = result.nota_id;
      updateCartUI();
      updateProfileBadges();
      U.closeModal('checkoutModal');
      openSuccess(result);
      refreshCatalog(true);
      loadProfileFromServer(false);
    } catch (err) {
      U.toast(err.message, 'error', 'Checkout gagal');
      if (/stok/i.test(err.message)) refreshCatalog(true);
    } finally {
      state.submitting = false;
      U.setLoading(btn, false);
    }
  }

  function openSuccess(result) {
    const isQris = String(result.metode_bayar).toLowerCase() !== 'cod';
    const meta = U.statusMeta('Diterima');
    const items = (result.items || []).map(function (it) {
      return '<div class="flex items-center justify-between gap-3 text-[11px]"><span class="text-slate-600 truncate">' + U.escape(it.nama_produk) + ' <span class="text-slate-400">× ' + it.jumlah + '</span></span><span class="font-bold text-slate-800 flex-shrink-0">' + U.rupiah(it.subtotal) + '</span></div>';
    }).join('');

    $('successContent').innerHTML =
      '<div class="p-6 text-center relative">' +
        '<button type="button" data-close-modal="successModal" class="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-50 text-slate-400 hover:bg-slate-100 grid place-items-center" aria-label="Tutup">' + W.icon('x', 'w-4 h-4') + '</button>' +
        '<div class="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center mx-auto">' + W.icon('check-circle', 'w-8 h-8') + '</div>' +
        '<h2 id="successTitle" class="font-display text-2xl font-extrabold text-brand-950 mt-4">Pesanan berhasil dibuat!</h2>' +
        '<p class="text-xs text-slate-500 mt-1.5">Terima kasih, pesanan Anda sudah masuk ke toko.</p>' +
        '<div class="mt-4 inline-flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">' +
          '<span class="text-[10px] text-slate-400 font-semibold">NO. NOTA</span>' +
          '<span class="font-mono text-xs font-extrabold text-brand-900">' + U.escape(result.nota_id) + '</span>' +
          '<button type="button" data-copy-nota="' + U.escape(result.nota_id) + '" class="text-slate-400 hover:text-brand-700" aria-label="Salin nota">' + W.icon('copy', 'w-3.5 h-3.5') + '</button>' +
        '</div>' +
        '<div class="mt-4 rounded-2xl border border-slate-100 bg-[#faf9f4] p-4 text-left">' +
          '<div class="flex items-center justify-between"><span class="text-xs text-slate-500">Total bayar</span><span class="font-display text-2xl font-extrabold text-brand-800">' + U.rupiah(result.total_bayar) + '</span></div>' +
          '<div class="mt-2 flex items-center justify-between text-[10px]"><span class="text-slate-400">' + U.paymentLabel(result.metode_bayar) + ' • ' + U.deliveryLabel(result.metode_kirim) + '</span><span class="badge badge-emerald">' + W.icon('sparkles', 'w-3 h-3') + ' +' + U.number(result.poin_didapat) + ' poin</span></div>' +
          '<div class="mt-3 pt-3 border-t border-slate-200 space-y-1.5">' + items + '</div>' +
        '</div>' +
        (isQris ?
          '<div class="mt-5">' +
            '<p class="text-[11px] font-extrabold text-brand-950">' + W.icon('qr-code', 'inline w-3.5 h-3.5 mr-1') + 'Pembayaran QRIS Instant</p>' +
            '<p class="text-[10px] text-slate-400 mt-1">Pindai QR untuk membayar <strong class="text-slate-600">' + U.rupiah(result.total_bayar) + '</strong>. QR bersifat dinamis untuk nota ini.</p>' +
            '<div id="qrisBox" class="qr-shell mx-auto mt-3 min-h-[206px] min-w-[206px] grid place-items-center"><span class="spinner text-brand-700"></span></div>' +
            '<p class="text-[9px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mt-3 leading-relaxed">Perhatian: pada mode demo QR ini hanya berisi data pesanan, bukan transaksi acquirer QRIS. Untuk pembayaran nyata, hubungkan payment gateway di backend. Konfirmasi pembayaran dilakukan admin.</p>' +
          '</div>'
          :
          '<div class="mt-5 rounded-xl bg-amber-50 border border-amber-100 p-3.5 text-left flex gap-2">' + W.icon('banknote', 'w-4 h-4 text-amber-600 flex-shrink-0') + '<p class="text-[10px] text-amber-800 leading-relaxed">Pesanan COD. Siapkan pembayaran <strong>' + U.rupiah(result.total_bayar) + '</strong> saat pesanan tiba atau diambil di toko.</p></div>'
        ) +
        '<div class="grid grid-cols-2 gap-2.5 mt-5">' +
          '<button type="button" data-close-modal="successModal" class="btn btn-outline">Lanjut belanja</button>' +
          '<button type="button" data-track-success="' + U.escape(result.nota_id) + '" class="btn btn-primary">Lacak pesanan ' + W.icon('arrow-right', 'w-3.5 h-3.5') + '</button>' +
        '</div>' +
        '<p class="text-[9px] text-slate-400 mt-3">Status pesanan: <strong>' + meta.label + '</strong> • Simpan nomor nota untuk pelacakan.</p>' +
      '</div>';
    U.openModal('successModal');
    W.hydrateIcons($('successContent'));
    if (isQris && result.qr_payload) {
      setTimeout(function () { drawQR('qrisBox', result.qr_payload); }, 120);
    }
  }

  function drawQR(containerId, payload) {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = '';
    try {
      if (typeof W.QRCode === 'undefined' && typeof window.QRCode === 'undefined') throw new Error('library');
      new window.QRCode(el, {
        text: payload,
        width: 190,
        height: 190,
        colorDark: '#0f172a',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 1
      });
    } catch (err) {
      const img = document.createElement('img');
      img.width = 190;
      img.height = 190;
      img.alt = 'QR pembayaran';
      img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=190x190&data=' + encodeURIComponent(payload);
      img.onerror = function () {
        el.innerHTML = '<div class="text-center p-3"><p class="text-[10px] text-slate-500">QR tidak dapat ditampilkan. Tunjukkan nomor nota kepada admin.</p></div>';
      };
      el.appendChild(img);
    }
  }

  /* ------------------------------ Tracking ------------------------------ */
  async function trackByNota(nota, silent) {
    const clean = String(nota || '').trim().toUpperCase();
    if (!clean) return U.toast('Masukkan nomor nota terlebih dahulu.', 'warning');
    $('trackNota').value = clean;
    if (!silent) {
      $('trackResult').innerHTML = '<div class="text-center py-12"><span class="spinner text-brand-700 !w-7 !h-7"></span><p class="text-xs text-slate-500 mt-3">Mencari pesanan ' + U.escape(clean) + '...</p></div>';
    }
    try {
      const data = await API.trackOrder(clean);
      const changed = state.currentTrackData && state.currentTrackData.status !== data.order.status;
      state.currentTrack = clean;
      state.currentTrackData = data.order;
      renderTracking(data.order);
      if (changed) U.toast('Status pesanan ' + clean + ' kini: ' + data.order.status, 'info', 'Status diperbarui');
    } catch (err) {
      state.currentTrackData = null;
      $('trackResult').innerHTML =
        '<div class="text-center py-10">' +
          '<div class="w-14 h-14 rounded-2xl bg-rose-50 text-rose-500 grid place-items-center mx-auto">' + W.icon('search', 'w-6 h-6') + '</div>' +
          '<h3 class="font-display text-lg font-bold text-brand-950 mt-4">Pesanan tidak ditemukan</h3>' +
          '<p class="text-xs text-slate-500 mt-2 max-w-sm mx-auto leading-relaxed">' + U.escape(err.message) + '</p>' +
          '<button type="button" data-track-retry class="btn btn-outline btn-sm mt-4">Coba lagi</button>' +
        '</div>';
      if (!silent) U.toast(err.message, 'error');
    }
  }

  async function pollTracking() {
    if (!state.currentTrack) return;
    try {
      const data = await API.trackOrder(state.currentTrack);
      const changed = state.currentTrackData && state.currentTrackData.status !== data.order.status;
      state.currentTrackData = data.order;
      if (changed) {
        renderTracking(data.order);
        U.toast('Status pesanan Anda kini: ' + data.order.status, 'info', 'Status diperbarui');
      } else if (!$('trackResult').querySelector('[data-tracking-card]')) {
        renderTracking(data.order);
      }
    } catch (e) { /* polling hening */ }
  }

  function renderTracking(order) {
    const status = U.statusMeta(order.status);
    const timeline = U.buildTimeline(order);
    const items = (order.items || []).map(function (it) {
      return '<div class="flex items-center gap-2.5 py-2 border-b border-slate-100 last:border-0">' +
        '<img src="' + U.escape(U.safeImage(it.gambar)) + '" alt="" class="w-8 h-8 rounded-lg object-cover bg-slate-100 flex-shrink-0">' +
        '<div class="flex-1 min-w-0"><p class="text-[10px] font-bold text-slate-700 line-clamp-1">' + U.escape(it.nama_produk) + '</p><p class="text-[9px] text-slate-400">' + it.jumlah + ' × ' + U.rupiah(it.harga_satuan) + '</p></div>' +
        '<span class="text-[10px] font-extrabold text-slate-700">' + U.rupiah(it.subtotal) + '</span>' +
      '</div>';
    }).join('');

    const timelineHtml = timeline.map(function (step, index) {
      const meta = U.statusMeta(step.status);
      return '<div class="relative flex gap-3.5 pb-5 last:pb-0">' +
        (index < timeline.length - 1 ? '<div class="absolute left-[17px] top-9 bottom-0 w-px ' + (step.done ? 'bg-emerald-300' : 'bg-slate-200') + '"></div>' : '') +
        '<div class="relative z-10 w-9 h-9 rounded-full grid place-items-center flex-shrink-0 border ' + (step.done ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-300') + '">' +
          W.icon(step.done ? 'check' : meta.icon, 'w-4 h-4') +
        '</div>' +
        '<div class="pt-0.5 min-w-0 flex-1">' +
          '<div class="flex items-center gap-2 flex-wrap"><p class="text-[11px] font-extrabold ' + (step.current ? 'text-brand-800' : step.done ? 'text-slate-700' : 'text-slate-400') + '">' + U.escape(step.label) + '</p>' +
          (step.current ? '<span class="badge badge-emerald !py-0 !text-[8px]">Saat ini</span>' : '') + '</div>' +
          '<p class="text-[10px] text-slate-400 mt-0.5 leading-relaxed">' + U.escape(step.description) + '</p>' +
          (step.at ? '<p class="text-[9px] font-semibold text-slate-400 mt-1">' + U.formatDateTime(step.at) + '</p>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    $('trackResult').innerHTML =
      '<div data-tracking-card class="w-full animate-fade-in">' +
        '<div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">' +
          '<div><p class="text-[9px] font-extrabold uppercase tracking-widest text-slate-400">Nomor nota</p>' +
            '<div class="flex items-center gap-2 mt-1"><h3 class="font-mono text-sm font-extrabold text-brand-950">' + U.escape(order.nota_id) + '</h3>' +
            '<button type="button" data-copy-nota class="text-slate-400 hover:text-brand-700" aria-label="Salin nota">' + W.icon('copy', 'w-3.5 h-3.5') + '</button></div>' +
            '<p class="text-[10px] text-slate-400 mt-1">' + U.formatDateTime(order.tanggal) + '</p></div>' +
          '<div class="flex items-center gap-2"><span class="' + status.badge + '">' + W.icon(status.icon, 'w-3 h-3') + status.label + '</span>' +
          '<button type="button" data-track-refresh class="btn btn-ghost btn-sm !p-1.5" aria-label="Muat ulang">' + W.icon('refresh', 'w-3.5 h-3.5') + '</button></div>' +
        '</div>' +
        '<div class="grid sm:grid-cols-2 gap-5 pt-4">' +
          '<div><p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">Perjalanan pesanan</p>' + timelineHtml + '</div>' +
          '<div>' +
            '<p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">Detail pesanan</p>' +
            '<div class="rounded-xl border border-slate-100 bg-[#fbfcfa] p-3">' + (items || '<p class="text-[10px] text-slate-400">Detail item tidak tersedia.</p>') +
              '<div class="flex justify-between items-end pt-3 mt-1 border-t border-slate-200"><span class="text-[10px] text-slate-400">Total</span><span class="font-display text-lg font-extrabold text-brand-800">' + U.rupiah(order.total_bayar) + '</span></div>' +
            '</div>' +
            '<div class="mt-3 rounded-xl bg-slate-50 p-3 space-y-1.5 text-[10px]">' +
              '<div class="flex gap-2"><span class="text-slate-400 w-16 flex-shrink-0">Penerima</span><span class="font-semibold text-slate-600">' + U.escape(order.nama_lengkap || '-') + '</span></div>' +
              '<div class="flex gap-2"><span class="text-slate-400 w-16 flex-shrink-0">Alamat</span><span class="font-semibold text-slate-600">' + U.escape(order.alamat || '-') + ', ' + U.escape(order.kelurahan || '') + '</span></div>' +
              '<div class="flex gap-2"><span class="text-slate-400 w-16 flex-shrink-0">Pengiriman</span><span class="font-semibold text-slate-600">' + U.deliveryLabel(order.metode_kirim) + '</span></div>' +
              '<div class="flex gap-2"><span class="text-slate-400 w-16 flex-shrink-0">Pembayaran</span><span class="font-semibold text-slate-600">' + U.paymentLabel(order.metode_bayar) + '</span></div>' +
            '</div>' +
            '<p class="text-[9px] text-slate-400 mt-3 flex items-center gap-1">' + W.icon('refresh', 'w-3 h-3') + 'Status diperbarui otomatis setiap 10 detik.</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    W.hydrateIcons($('trackResult'));
  }

  /* ------------------------------- Profile ------------------------------ */
  function updateProfileBadges() {
    const p = state.profile || {};
    const poin = Number(p.poin || 0);
    if ($('profilePointsBadge')) $('profilePointsBadge').textContent = U.number(poin) + ' poin';
    if ($('heroPoints')) $('heroPoints').textContent = U.number(poin);
    if ($('profilePoints')) $('profilePoints').textContent = U.number(poin);
    if ($('profileTotalBelanja')) $('profileTotalBelanja').textContent = U.rupiah(p.total_belanja || 0);
    if ($('profileMemberSince')) {
      $('profileMemberSince').textContent = p.created_at ? 'Member sejak ' + U.formatDate(p.created_at, { month: 'long', year: 'numeric' }) : 'Belum ada transaksi';
    }
  }

  function fillProfileForm() {
    const form = $('profileForm');
    if (!form) return;
    form.elements['nama_lengkap'].value = state.profile.nama_lengkap || '';
    form.elements['telepon'].value = state.profile.telepon || '';
    form.elements['alamat'].value = state.profile.alamat || '';
    form.elements['kelurahan'].value = state.profile.kelurahan || C.STORE.kelurahan;
    form.elements['kecamatan'].value = state.profile.kecamatan || C.STORE.kecamatan;
  }

  function saveProfileState() {
    U.storage.set(C.PROFILE_KEY, state.profile);
    updateProfileBadges();
  }

  function saveProfile(e) {
    e.preventDefault();
    const form = $('profileForm');
    const fd = new FormData(form);
    state.profile = Object.assign({}, state.profile, {
      nama_lengkap: String(fd.get('nama_lengkap') || '').trim(),
      telepon: U.normalizePhone(fd.get('telepon')),
      alamat: String(fd.get('alamat') || '').trim(),
      kelurahan: String(fd.get('kelurahan') || '').trim(),
      kecamatan: String(fd.get('kecamatan') || '').trim()
    });
    if (state.profile.telepon && state.profile.telepon.length < 9) {
      return U.toast('Nomor WhatsApp tidak valid.', 'warning');
    }
    saveProfileState();
    fillProfileForm();
    renderProfileOrders();
    U.toast('Profil pengiriman berhasil disimpan.', 'success');
    if (state.profile.telepon) loadProfileFromServer(false);
  }

  function openProfile() {
    updateProfileBadges();
    fillProfileForm();
    renderProfileOrders();
    U.openModal('profileModal');
    if (state.profile.telepon) loadProfileFromServer(false);
  }

  async function loadProfileFromServer(showToast) {
    const phone = state.profile.telepon;
    if (!phone) {
      renderProfileOrders();
      return;
    }
    try {
      const data = await API.getProfile(phone);
      if (data.pelanggan) {
        state.profile = Object.assign({}, state.profile, {
          id: data.pelanggan.id || state.profile.id,
          nama_lengkap: state.profile.nama_lengkap || data.pelanggan.nama_lengkap,
          alamat: state.profile.alamat || data.pelanggan.alamat,
          kelurahan: data.pelanggan.kelurahan || state.profile.kelurahan,
          kecamatan: data.pelanggan.kecamatan || state.profile.kecamatan,
          poin: Number(data.pelanggan.poin || 0),
          total_belanja: Number(data.pelanggan.total_belanja || 0),
          created_at: data.pelanggan.created_at || state.profile.created_at
        });
        saveProfileState();
      }
      if (Array.isArray(data.pesanan)) {
        state.serverOrders = data.pesanan;
        renderProfileOrders();
      }
      if (showToast) U.toast('Riwayat pesanan dan poin berhasil dimuat.', 'success');
    } catch (err) {
      if (showToast) U.toast(err.message, 'error');
    }
  }

  function renderProfileOrders() {
    const wrap = $('profileOrders');
    if (!wrap) return;
    const orders = (state.serverOrders && state.serverOrders.length ? state.serverOrders : state.localOrders) || [];
    if (!orders.length) {
      wrap.innerHTML =
        '<div class="rounded-xl border border-dashed border-slate-200 p-5 text-center">' +
          '<p class="text-[11px] font-semibold text-slate-500">Belum ada pesanan.</p>' +
          '<p class="text-[10px] text-slate-400 mt-1">Pesanan pertama Anda akan muncul di sini.</p>' +
        '</div>';
      return;
    }
    wrap.innerHTML = orders.slice(0, 6).map(function (o) {
      const meta = U.statusMeta(o.status);
      return '<div class="rounded-xl border border-slate-100 bg-white p-3 flex items-center gap-3">' +
        '<div class="w-9 h-9 rounded-xl bg-slate-50 text-slate-500 grid place-items-center flex-shrink-0">' + W.icon('receipt', 'w-4 h-4') + '</div>' +
        '<div class="flex-1 min-w-0"><div class="flex items-center gap-2 flex-wrap"><p class="font-mono text-[10px] font-extrabold text-brand-950">' + U.escape(o.nota_id) + '</p><span class="' + meta.badge + ' !py-0 !text-[8px]">' + U.escape(o.status) + '</span></div>' +
          '<p class="text-[9px] text-slate-400 mt-1">' + U.formatDate(o.tanggal) + ' • ' + U.rupiah(o.total_bayar) + (o.item_count ? ' • ' + o.item_count + ' item' : '') + '</p></div>' +
        '<button type="button" data-track-order="' + U.escape(o.nota_id) + '" class="btn btn-outline btn-sm !py-1.5 flex-shrink-0">Lacak</button>' +
      '</div>';
    }).join('');
    W.hydrateIcons(wrap);
  }

  /* ------------------------------- Nav ---------------------------------- */
  function scrollToSection(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveNav(id);
  }

  function setActiveNav(id) {
    document.querySelectorAll('.nav-link').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('href') === '#' + id);
    });
    document.querySelectorAll('[data-mobile-nav]').forEach(function (a) {
      a.classList.toggle('active', a.dataset.mobileNav === id);
    });
  }

  function updateScrollSpy() {
    const ids = ['beranda', 'katalog', 'lacak', 'cara-belanja'];
    const offset = 150;
    let current = 'beranda';
    ids.forEach(function (id) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= offset) current = id;
    });
    setActiveNav(current);
  }

  function toggleClearButtons() {
    const has = !!state.query;
    ['clearSearch', 'clearSearchMobile'].forEach(function (id) {
      const el = $(id);
      if (el) el.classList.toggle('hidden', !has);
    });
  }

  W.StoreApp = { state: state, refreshCatalog: refreshCatalog };
  document.addEventListener('DOMContentLoaded', init);
})(window.WGK = window.WGK || {});
