/* ==========================================================================
   Storefront — tampilan halaman pelanggan
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const App = W.App;
  const state = App.state;
  const V = App.views;
  const $ = function (id) { return document.getElementById(id); };
  const P = 'img/placeholder.svg';

  function img(url) {
    return U.safeImage(url) || P;
  }

  function stockPill(p) {
    const meta = R.stockStatus(p.stok, state.settings.low_stock);
    return '<span class="stock-pill ' + meta.className + '">' + U.escape(R.stockHint(p.stok)) + '</span>';
  }

  function priceBlock(p, big) {
    const promo = p.promo && p.harga_efektif < p.harga_normal;
    const reseller = Number(p.harga_efektif) < Number(p.harga_normal) && !promo;
    return '<div class="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0">' +
      '<span class="' + (promo || reseller ? 'price-promo' : 'font-extrabold text-slate-900') +
        (big ? ' text-xl' : ' text-base') + '">' + U.rupiah(p.harga_efektif) + '</span>' +
      (promo || reseller
        ? '<span class="price-normal">' + U.rupiah(p.harga_normal) + '</span>'
        : '') +
      (promo && p.promo_badge ? '<span class="promo-badge">' + U.escape(p.promo_badge) + '</span>' : '') +
      (reseller ? '<span class="promo-badge" style="background:#0f766e">Harga warung</span>' : '') +
      '</div>';
  }

  /* ------------------------------ Beranda --------------------------------- */
  V.renderHome = function () {
    const greet = $('heroGreeting');
    if (greet) greet.textContent = U.greeting() + ', selamat belanja';
    const open = App.storeOpen();
    const isOpen = state.meta.toko_buka === undefined ? open.buka : !!state.meta.toko_buka;
    const pill = $('storeStatusPill');
    if (pill) {
      pill.textContent = isOpen ? 'Buka' : 'Tutup';
      pill.className = 'badge ' + (isOpen ? 'badge-emerald' : 'badge-rose') + ' ml-auto';
    }
    const banner = $('storeClosedBanner');
    if (banner) {
      banner.classList.toggle('hidden', isOpen);
      const text = $('storeClosedText');
      if (text) text.textContent = state.meta.toko_pesan || open.pesan;
    }
    const poinPill = $('heroPoinPill');
    const poin = $('heroPoin');
    if (poinPill && poin) {
      poinPill.classList.toggle('hidden', state.points <= 0);
      poinPill.classList.toggle('inline-flex', state.points > 0);
      poin.textContent = U.number(state.points);
    }
    V.renderPromoStrip();
    V.renderCategories();
    V.renderCatalog();
  };

  V.renderPromoStrip = function () {
    const wrap = $('homePromoWrap');
    const strip = $('homePromoStrip');
    if (!wrap || !strip) return;
    const list = (state.promoProducts || []).filter(function (p) { return p.promo; }).slice(0, 8);
    wrap.classList.toggle('hidden', !list.length);
    strip.innerHTML = list.map(function (p) {
      return '<button type="button" data-open-product="' + U.escape(p.id) + '" class="w-44 flex-shrink-0 overflow-hidden rounded-2xl border border-rose-100 bg-white text-left shadow-sm">' +
        '<div class="relative h-28 bg-slate-100"><img src="' + U.escape(img(p.gambar)) + '" alt="" loading="lazy" class="h-full w-full object-cover" onerror="' + U.fallbackImage + '">' +
        '<span class="promo-badge absolute left-2 top-2">' + U.escape(p.promo_badge || 'Promo') + '</span></div>' +
        '<div class="p-2.5"><p class="line-clamp-2 text-sm font-bold leading-snug text-slate-800">' + U.escape(p.nama_produk) + '</p>' +
        '<div class="mt-1 flex items-baseline gap-1"><span class="text-base font-extrabold text-rose-700">' + U.rupiah(p.harga_efektif) + '</span>' +
        '<span class="price-normal">' + U.rupiah(p.harga_normal) + '</span></div>' +
        '<p class="mt-0.5 text-xs font-semibold text-slate-500">' + U.escape(p.promo && p.promo.berakhir ? p.promo.berakhir : '') + '</p></div>' +
        '</button>';
    }).join('');
    W.hydrateIcons(strip);
  };

  V.renderCategories = function () {
    const wrap = $('categoryChips');
    if (!wrap) return;
    const cats = [{ id: 'semua', nama_kategori: 'Semua', ikon: '🛒' }].concat(state.categories);
    wrap.innerHTML = cats.map(function (c) {
      const active = state.category === c.id;
      return '<button type="button" data-cat="' + U.escape(c.id) + '" class="chip flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 font-bold ' +
        (active ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 bg-white text-slate-700') + '">' +
        '<span aria-hidden="true">' + U.escape(c.ikon || '•') + '</span>' + U.escape(c.nama_kategori) + '</button>';
    }).join('');
    wrap.onclick = function (e) {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.category = btn.getAttribute('data-cat');
      V.renderCategories();
      V.renderCatalog();
    };
  };

  V.filteredProducts = function () {
    let list = state.catalog.filter(function (p) { return p.aktif !== false; });
    if (state.category && state.category !== 'semua') {
      list = list.filter(function (p) { return String(p.kategori_id) === String(state.category); });
    }
    if (state.search && state.search.trim()) {
      list = R.searchProducts(list, state.search);
      return list;
    }
    const sorted = list.slice();
    if (state.sort === 'promo') {
      sorted.sort(function (a, b) { return Number(b.total_diskon || 0) - Number(a.total_diskon || 0); });
    } else if (state.sort === 'murah') {
      sorted.sort(function (a, b) { return Number(a.harga_efektif) - Number(b.harga_efektif); });
    } else if (state.sort === 'mahal') {
      sorted.sort(function (a, b) { return Number(b.harga_efektif) - Number(a.harga_efektif); });
    } else if (state.sort === 'nama') {
      sorted.sort(function (a, b) { return String(a.nama_produk).localeCompare(String(b.nama_produk), 'id'); });
    } else {
      sorted.sort(function (a, b) { return Number(b.penjualan || 0) - Number(a.penjualan || 0); });
    }
    return sorted;
  };

  V.renderCatalog = function () {
    const grid = $('productGrid');
    const empty = $('productEmpty');
    const count = $('productCount');
    if (!grid) return;
    const list = V.filteredProducts();
    if (count) {
      count.textContent = list.length
        ? list.length + ' barang' + (state.search ? ' untuk "' + state.search + '"' : '')
        : 'Tidak ada barang yang cocok';
    }
    if (empty) empty.classList.toggle('hidden', list.length > 0);
    grid.innerHTML = list.map(V.productCard).join('');
    W.hydrateIcons(grid);
  };

  V.productCard = function (p) {
    const habis = Number(p.stok) <= 0;
    return '<article class="product-card overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">' +
      '<button type="button" data-open-product="' + U.escape(p.id) + '" class="block w-full text-left">' +
        '<div class="relative aspect-[4/3] overflow-hidden bg-slate-100">' +
          '<img src="' + U.escape(img(p.gambar)) + '" alt="' + U.escape(p.nama_produk) + '" loading="lazy" class="product-img h-full w-full object-cover' + (habis ? ' opacity-60 grayscale' : '') + '" onerror="' + U.fallbackImage + '">' +
          (p.promo_badge ? '<span class="promo-badge absolute left-2 top-2">' + U.escape(p.promo_badge) + '</span>' : '') +
          (habis ? '<span class="absolute inset-x-0 bottom-0 bg-slate-900/75 py-1 text-center text-xs font-extrabold text-white">Stok habis</span>' : '') +
        '</div>' +
        '<div class="p-2.5 pb-1">' +
          '<h3 class="line-clamp-2 text-[.95rem] font-bold leading-snug text-slate-800">' + U.escape(p.nama_produk) + '</h3>' +
          priceBlock(p) +
          '<p class="mt-0.5 text-xs text-slate-500">' + U.escape(p.satuan || 'pcs') + '</p>' +
        '</div>' +
      '</button>' +
      '<div class="px-2.5 pb-2.5 pt-1.5 flex flex-col gap-1.5">' +
        '<div class="flex items-center justify-between">' + stockPill(p) + '</div>' +
        (habis
          ? '<button type="button" data-alert-product="' + U.escape(p.id) + '" class="btn btn-outline btn-sm w-full py-1 text-xs"><span data-icon="bell" data-icon-class="w-3.5 h-3.5"></span> Kabari</button>'
          : '<div class="grid grid-cols-2 gap-1.5 w-full">' +
              '<button type="button" data-add-cart="' + U.escape(p.id) + '" class="btn btn-outline btn-sm !px-1 !py-1 text-[.74rem] font-bold" title="Tambah ke keranjang"><span data-icon="cart" data-icon-class="w-3.5 h-3.5"></span> Keranjang</button>' +
              '<button type="button" data-buy-direct="' + U.escape(p.id) + '" class="btn btn-primary btn-sm !px-1 !py-1 text-[.74rem] font-bold" title="Beli langsung"><span data-icon="zap" data-icon-class="w-3.5 h-3.5"></span> Beli</button>' +
            '</div>') +
      '</div>' +
      '</article>';
  };

  /* ------------------------------- Promo ---------------------------------- */
  V.renderPromo = function () {
    const chips = $('promoCategoryChips');
    const list = $('promoList');
    const count = $('promoCount');
    const empty = $('promoEmpty');
    if (!list) return;
    if (chips) {
      const cats = [{ id: 'semua', nama_kategori: 'Semua', ikon: '🏷️' }].concat(state.categories);
      chips.innerHTML = cats.map(function (c) {
        const active = state.promoCategory === c.id;
        return '<button type="button" data-promo-cat="' + U.escape(c.id) + '" class="chip flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 font-bold ' +
          (active ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-200 bg-white text-slate-700') + '">' +
          '<span aria-hidden="true">' + U.escape(c.ikon || '•') + '</span>' + U.escape(c.nama_kategori) + '</button>';
      }).join('');
      chips.onclick = function (e) {
        const btn = e.target.closest('[data-promo-cat]');
        if (!btn) return;
        state.promoCategory = btn.getAttribute('data-promo-cat');
        V.renderPromo();
      };
    }
    const now = new Date();
    let promos = state.promoProducts.filter(function (p) {
      return p.promo && R.isActiveWindow(p.promo.mulai, p.promo.selesai, now);
    });
    if (state.promoCategory !== 'semua') {
      promos = promos.filter(function (p) { return String(p.kategori_id) === String(state.promoCategory); });
    }
    promos.sort(function (a, b) { return Number(b.total_diskon) - Number(a.total_diskon); });
    if (count) count.textContent = promos.length ? promos.length + ' barang sedang promo' : '';
    if (empty) empty.classList.toggle('hidden', promos.length > 0);
    list.innerHTML = promos.map(function (p) {
      const habis = Number(p.stok) <= 0;
      const percent = p.harga_normal ? Math.round(Number(p.total_diskon) / Number(p.harga_normal) * 100) : 0;
      return '<article class="card overflow-hidden">' +
        '<div class="flex gap-3 p-3">' +
          '<button type="button" data-open-product="' + U.escape(p.id) + '" class="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-xl bg-slate-100">' +
            '<img src="' + U.escape(img(p.gambar)) + '" alt="" loading="lazy" class="h-full w-full object-cover" onerror="' + U.fallbackImage + '">' +
            '<span class="promo-badge absolute left-1 top-1">-' + percent + '%</span>' +
          '</button>' +
          '<div class="min-w-0 flex-1">' +
            '<button type="button" data-open-product="' + U.escape(p.id) + '" class="block w-full text-left">' +
              '<h3 class="line-clamp-2 text-base font-extrabold leading-snug text-slate-900">' + U.escape(p.nama_produk) + '</h3>' +
              '<p class="mt-0.5 text-xs font-semibold text-slate-500">' + U.escape(App.categoryName(p.kategori_id)) + ' · ' + U.escape(p.satuan || 'pcs') + '</p>' +
            '</button>' +
            priceBlock(p) +
            '<p class="mt-1 text-xs font-bold text-rose-700">' + U.escape(p.promo ? R.daysLeftLabel(p.promo.selesai, now) : '') + '</p>' +
            '<div class="mt-2 flex items-center gap-2">' + stockPill(p) +
              (habis
                ? '<button type="button" data-alert-product="' + U.escape(p.id) + '" class="btn btn-outline btn-sm ml-auto"><span data-icon="bell" data-icon-class="w-4 h-4"></span> Kabari saya</button>'
                : '<div class="ml-auto flex items-center gap-1.5">' +
                    '<button type="button" data-add-cart="' + U.escape(p.id) + '" class="btn btn-outline btn-sm px-2 text-xs font-bold" title="Tambah ke keranjang"><span data-icon="cart" data-icon-class="w-3.5 h-3.5"></span> +Keranjang</button>' +
                    '<button type="button" data-buy-direct="' + U.escape(p.id) + '" class="btn btn-primary btn-sm px-2.5 text-xs font-bold" title="Beli langsung"><span data-icon="zap" data-icon-class="w-3.5 h-3.5"></span> Beli</button>' +
                  '</div>') +
            '</div>' +
          '</div>' +
        '</div>' +
        '</article>';
    }).join('');
    W.hydrateIcons(list);
  };

  /* ---------------------------- Detail produk ------------------------------ */
  V.openProduct = function (id) {
    const p = App.productById(id);
    if (!p) return;
    state.cartDetail = { id: p.id, jumlah: 1 };
    V.renderProductModal();
    U.openModal('productModal');
  };

  V.renderProductModal = function () {
    const body = $('productModalBody');
    const p = App.productById(state.cartDetail.id);
    if (!body || !p) return;
    const habis = Number(p.stok) <= 0;
    const max = Math.max(1, Number(p.stok || 1));
    const qty = Math.min(max, Math.max(1, Number(state.cartDetail.jumlah || 1)));
    state.cartDetail.jumlah = qty;
    const promo = p.promo && p.harga_efektif < p.harga_normal;
    body.innerHTML =
      '<div class="relative">' +
        '<img src="' + U.escape(img(p.gambar)) + '" alt="' + U.escape(p.nama_produk) + '" class="h-56 w-full object-cover sm:h-72" onerror="' + U.fallbackImage + '">' +
        '<button type="button" class="btn btn-icon absolute right-3 top-3 bg-white/95 text-slate-700 shadow" data-close-modal="productModal" aria-label="Tutup">' +
          '<span data-icon="x" data-icon-class="w-5 h-5"></span></button>' +
        (p.promo_badge ? '<span class="promo-badge absolute left-3 top-3 text-sm">' + U.escape(p.promo_badge) + '</span>' : '') +
      '</div>' +
      '<div class="p-4 sm:p-6">' +
        '<p class="text-sm font-bold text-brand-700">' + U.escape(App.categoryName(p.kategori_id)) + '</p>' +
        '<h2 class="mt-1 text-2xl font-extrabold leading-tight text-slate-900">' + U.escape(p.nama_produk) + '</h2>' +
        '<div class="mt-2 flex flex-wrap items-center gap-2">' + stockPill(p) +
          '<span class="text-sm text-slate-500">' + U.escape(p.satuan || 'pcs') + '</span>' +
          (p.promo && p.promo.berakhir ? '<span class="text-sm font-bold text-rose-700">' + U.escape(p.promo.berakhir) + '</span>' : '') +
        '</div>' +
        '<div class="mt-3">' + priceBlock(p, true) + '</div>' +
        '<p class="mt-3 text-sm leading-relaxed text-slate-600">' + U.escape(p.deskripsi || 'Barang kebutuhan harian dengan harga grosir.') + '</p>' +
        (habis
          ? '<div class="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">Barang ini sedang habis. Kami bisa mengabari Anda lewat WhatsApp saat tersedia lagi.</div>' +
            '<button type="button" data-alert-product="' + U.escape(p.id) + '" class="btn btn-wa mt-3 w-full"><span data-icon="bell" data-icon-class="w-5 h-5"></span> Kabari saya saat tersedia</button>'
          : '<div class="mt-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">' +
              '<span class="text-sm font-bold text-slate-700">Jumlah</span>' +
              '<div class="ml-auto flex items-center gap-2">' +
                '<button type="button" class="qty-btn" data-detail-qty="-1" aria-label="Kurangi"><span data-icon="minus" data-icon-class="w-5 h-5"></span></button>' +
                '<span class="w-10 text-center text-xl font-extrabold">' + qty + '</span>' +
                '<button type="button" class="qty-btn" data-detail-qty="1" aria-label="Tambah"><span data-icon="plus" data-icon-class="w-5 h-5"></span></button>' +
              '</div>' +
            '</div>' +
            '<div class="mt-4 grid grid-cols-2 gap-2.5">' +
              '<button type="button" data-detail-add class="btn btn-outline btn-lg w-full font-extrabold text-sm sm:text-base"><span data-icon="cart" data-icon-class="w-5 h-5"></span> Tambah ke Keranjang</button>' +
              '<button type="button" data-detail-buy class="btn btn-primary btn-lg w-full font-extrabold text-sm sm:text-base shadow-lg shadow-brand-700/20"><span data-icon="zap" data-icon-class="w-5 h-5"></span> Beli Langsung</button>' +
            '</div>' +
            (Number(p.stok) <= 5 ? '<p class="mt-2 text-center text-sm font-extrabold text-amber-700">Tinggal ' + p.stok + ', buruan!</p>' : '<p class="mt-2 text-center text-sm text-slate-500">Sisa ' + p.stok + ' ' + U.escape(p.satuan || 'pcs') + '</p>')) +
        '<p class="mt-3 text-center text-xs text-slate-400">Harga dan stok diperbarui otomatis. Angka akhir dihitung ulang saat pesanan dibuat.</p>' +
      '</div>';
    W.hydrateIcons(body);
  };

  /* ------------------------------ Keranjang -------------------------------- */
  V.renderCart = function () {
    const lines = App.lines();
    const box = $('cartLines');
    const empty = $('cartEmpty');
    const countText = $('cartCountText');
    if (!box) return;
    const totals = App.totals();
    if (countText) countText.textContent = lines.length ? totals.count + ' barang di keranjang' : 'Belum ada barang';
    if (empty) empty.classList.toggle('hidden', lines.length > 0);
    box.innerHTML = lines.map(function (l) {
      const p = l.produk;
      return '<div class="cart-line items-start">' +
        '<button type="button" data-open-product="' + U.escape(p.id) + '" class="h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-slate-100">' +
          '<img src="' + U.escape(img(p.gambar)) + '" alt="" class="h-full w-full object-cover" onerror="' + U.fallbackImage + '"></button>' +
        '<div class="min-w-0 flex-1">' +
          '<p class="line-clamp-2 text-sm font-bold leading-snug text-slate-900">' + U.escape(p.nama_produk) + '</p>' +
          '<div class="mt-0.5 flex items-baseline gap-1.5"><span class="text-sm font-extrabold text-slate-900">' + U.rupiah(l.harga_efektif) + '</span>' +
            (l.diskon_promo > 0 ? '<span class="price-normal">' + U.rupiah(l.harga_normal) + '</span>' : '') + '</div>' +
          '<div class="mt-1.5 flex items-center gap-2">' +
            '<button type="button" class="qty-btn" data-cart-minus="' + U.escape(p.id) + '" aria-label="Kurangi"><span data-icon="minus" data-icon-class="w-4 h-4"></span></button>' +
            '<span class="w-8 text-center text-base font-extrabold">' + l.jumlah + '</span>' +
            '<button type="button" class="qty-btn" data-cart-plus="' + U.escape(p.id) + '" aria-label="Tambah"' + (l.jumlah >= Number(p.stok) ? ' disabled' : '') + '><span data-icon="plus" data-icon-class="w-4 h-4"></span></button>' +
            '<button type="button" class="btn btn-ghost btn-sm ml-1 px-2 text-rose-600" data-cart-remove="' + U.escape(p.id) + '"><span data-icon="trash" data-icon-class="w-4 h-4"></span> Hapus</button>' +
          '</div>' +
        '</div>' +
        '<span class="flex-shrink-0 text-sm font-extrabold text-slate-900">' + U.rupiah(l.subtotal) + '</span>' +
      '</div>';
    }).join('');
    W.hydrateIcons(box);

    const notes = $('cartStockNotes');
    if (notes) {
      notes.innerHTML = (state.cartNotes || []).map(function (n) {
        return '<div class="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"><span data-icon="alert-triangle" data-icon-class="w-4 h-4 flex-shrink-0"></span><span>' + U.escape(n) + '</span></div>';
      }).join('');
      W.hydrateIcons(notes);
    }

    const subtotal = $('cartSubtotal');
    if (subtotal) subtotal.textContent = U.rupiah(totals.subtotal);
    const discount = $('cartDiscount');
    if (discount) discount.textContent = '-' + U.rupiah(totals.diskon_promo);
    const total = $('cartTotal');
    if (total) total.textContent = U.rupiah(totals.total);
    const hint = $('cartShippingHint');
    if (hint) hint.textContent = 'Gratis ≤ ' + state.settings.radius_gratis_km + ' km*';
    const free = $('cartFreeHint');
    if (free) {
      const prog = R.freeShippingProgress(totals.subtotal_setelah_promo, state.settings);
      free.classList.toggle('hidden', !totals.lines.length || prog.memenuhi);
      if (!prog.memenuhi && totals.lines.length) {
        free.textContent = 'Belanja ' + U.rupiah(prog.kurang) + ' lagi untuk gratis ongkir (radius ' +
          state.settings.radius_gratis_km + ' km).';
      }
    }
    const checkoutBtn = $('cartCheckoutBtn');
    if (checkoutBtn) checkoutBtn.disabled = !lines.length;
    App.updateCartBadge();
  };

  /* ------------------------------- Pesanan --------------------------------- */
  V.orderCard = function (order) {
    const meta = U.statusMeta(order.status);
    const items = (order.items || []).slice(0, 4).map(function (it) {
      return '<li class="flex items-center justify-between gap-2 text-sm"><span class="min-w-0 truncate text-slate-600">' + U.escape(it.nama_produk) + ' <span class="text-slate-400">×' + it.jumlah + '</span></span>' +
        '<span class="flex-shrink-0 font-bold text-slate-800">' + U.rupiah(it.subtotal || (it.harga_satuan * it.jumlah)) + '</span></li>';
    }).join('');
    const more = (order.items || []).length > 4
      ? '<li class="text-xs font-semibold text-slate-500">+' + ((order.items || []).length - 4) + ' barang lain</li>' : '';
    return '<article class="card p-4">' +
      '<div class="flex flex-wrap items-start justify-between gap-2">' +
        '<div><p class="font-mono text-sm font-extrabold text-slate-900">' + U.escape(order.nota_id) + '</p>' +
          '<p class="text-xs text-slate-500">' + U.formatDateTime(order.tanggal) + ' · ' + U.escape(U.deliveryLabel(order.metode_kirim)) + '</p></div>' +
        '<span class="' + meta.badge + '">' + U.escape(meta.label) + '</span>' +
      '</div>' +
      '<ul class="mt-3 space-y-1 border-t border-slate-100 pt-2">' + items + more + '</ul>' +
      '<div class="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">' +
        '<span class="text-sm text-slate-500">Total</span><span class="text-base font-extrabold">' + U.rupiah(order.total_bayar) + '</span>' +
      '</div>' +
      '<div class="mt-3 flex flex-wrap gap-2">' +
        '<button type="button" class="btn btn-outline btn-sm" data-track-nota="' + U.escape(order.nota_id) + '"><span data-icon="search" data-icon-class="w-4 h-4"></span> Lacak</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-reorder-order="' + U.escape(order.nota_id) + '"><span data-icon="rotate" data-icon-class="w-4 h-4"></span> Pesan lagi</button>' +
      '</div>' +
      '</article>';
  };

  V.renderOrders = function () {
    const list = $('orderList');
    const empty = $('orderEmpty');
    if (!list) return;
    const orders = state.orders || [];
    if (empty) empty.classList.toggle('hidden', orders.length > 0);
    list.innerHTML = orders.slice(0, 30).map(V.orderCard).join('');
    W.hydrateIcons(list);
    const last = $('trackResult');
    if (last && !state.trackingOrder) last.innerHTML = '';
  };

  V.renderTracking = function (order) {
    const box = $('trackResult');
    if (!box || !order) return;
    const meta = U.statusMeta(order.status);
    const cancelled = R.isCancelStatus(order.status);
    const timeline = U.buildTimeline(order).map(function (step) {
      return '<li class="flex gap-3">' +
        '<span class="mt-0.5 grid h-7 w-7 flex-shrink-0 place-items-center rounded-full ' + (step.done ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-500') + '">' +
          (step.done ? W.icon('check', 'w-4 h-4') : '<span class="text-xs font-bold">' + (U.STATUSES.indexOf(step.status) + 1) + '</span>') + '</span>' +
        '<div class="min-w-0"><p class="text-sm font-extrabold ' + (step.current ? 'text-brand-700' : 'text-slate-800') + '">' + U.escape(step.label) + '</p>' +
          '<p class="text-xs text-slate-500">' + U.escape(step.description) + '</p>' +
          (step.at ? '<p class="text-xs font-semibold text-slate-400">' + U.formatDateTime(step.at) + '</p>' : '') + '</div></li>';
    }).join('');
    box.innerHTML =
      '<div class="rounded-2xl border ' + (cancelled ? 'border-rose-200 bg-rose-50' : 'border-brand-100 bg-brand-50/40') + ' p-4">' +
        '<div class="flex flex-wrap items-start justify-between gap-2"><div><p class="font-mono text-base font-extrabold">' + U.escape(order.nota_id) + '</p>' +
          '<p class="text-sm text-slate-600">' + U.formatDateTime(order.tanggal) + '</p></div><span class="' + meta.badge + '">' + U.escape(meta.label) + '</span></div>' +
        '<p class="mt-2 text-sm font-semibold text-slate-700">' + U.escape(meta.desc) + '</p>' +
        (order.alasan_batal ? '<p class="mt-1 text-sm text-rose-700">Alasan: ' + U.escape(order.alasan_batal) + '</p>' : '') +
        (cancelled ? '' : '<ul class="mt-4 space-y-3">' + timeline + '</ul>') +
        '<div class="mt-3 flex flex-wrap gap-2">' +
          '<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="' + U.escape(R.whatsappLink(CFG.STORE.whatsapp, 'Halo, saya mau tanya pesanan ' + order.nota_id + '.')) + '"><span data-icon="whatsapp" data-icon-class="w-4 h-4"></span> Tanya via WhatsApp</a>' +
          '<button type="button" class="btn btn-outline btn-sm" data-close-track>Turunkan</button>' +
        '</div>' +
      '</div>';
    W.hydrateIcons(box);
    const close = box.querySelector('[data-close-track]');
    if (close) close.addEventListener('click', function () { box.innerHTML = ''; state.trackingOrder = null; });
  };

  /* -------------------------------- Akun ----------------------------------- */
  V.renderProfile = function () {
    const profile = state.profile || {};
    ['acNama', 'acTelepon', 'acAlamat'].forEach(function (id, i) {
      const el = $(id);
      if (!el) return;
      const key = ['nama_lengkap', 'telepon', 'alamat'][i];
      if (document.activeElement !== el) el.value = profile[key] || '';
    });
    const kel = $('acKelurahan');
    if (kel) {
      if (!kel.options.length) App.setupVillageOptions();
      if (document.activeElement !== kel) kel.value = profile.kelurahan || CFG.STORE.kelurahan;
    }
    const tipe = $('acTipe');
    if (tipe) {
      const warung = state.customer && String(state.customer.tipe).toLowerCase() === 'warung';
      tipe.textContent = warung ? 'Warung / Reseller' : 'Pelanggan umum';
      tipe.className = 'badge ' + (warung ? 'badge-amber' : 'badge-slate');
    }
    const poin = $('acPoin');
    if (poin) poin.textContent = U.number(state.points);
    const progress = state.pointsProgress || R.nextVoucherProgress(state.points, state.voucherCatalog);
    const progressText = $('acProgressText');
    if (progressText) {
      progressText.textContent = progress.next
        ? (progress.kurang > 0
          ? 'Kurang ' + U.number(progress.kurang) + ' poin lagi untuk ' + progress.next.nama
          : 'Poin cukup untuk ' + progress.next.nama)
        : 'Tukar poin jadi voucher belanja.';
    }
    const bar = $('acProgressBar');
    if (bar) bar.style.width = (progress.persen || 0) + '%';
    const available = (state.vouchers || []).filter(function (v) {
      return String(v.status_efektif || v.status).toLowerCase() === 'tersedia';
    });
    const count = $('acVoucherCount');
    if (count) count.textContent = String(available.length);
    V.renderRoutines();
    V.renderAccountVouchers();
    V.renderAccountAlerts();
  };

  V.renderRoutines = function () {
    const box = $('routineList');
    if (!box) return;
    const list = state.routines || [];
    if (!list.length) {
      box.innerHTML = '<p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum ada daftar rutin. Isi keranjang lalu tekan "Simpan jadi Belanja Bulanan".</p>';
      return;
    }
    box.innerHTML = list.map(function (r) {
      return '<div class="rounded-xl border border-slate-200 p-3">' +
        '<div class="flex items-start justify-between gap-2"><div><p class="font-extrabold text-slate-900">' + U.escape(r.nama) + '</p>' +
          '<p class="text-xs text-slate-500">' + (r.items || []).length + ' jenis barang</p></div>' +
          '<button type="button" class="btn btn-ghost btn-sm px-2 text-rose-600" data-delete-routine="' + U.escape(r.id) + '" aria-label="Hapus daftar"><span data-icon="trash" data-icon-class="w-4 h-4"></span></button></div>' +
        '<button type="button" class="btn btn-primary btn-sm mt-2 w-full" data-reorder-routine="' + U.escape(r.id) + '"><span data-icon="rotate" data-icon-class="w-4 h-4"></span> Pesan ulang sekali klik</button>' +
        '</div>';
    }).join('');
    W.hydrateIcons(box);
  };

  function voucherCard(v, withCode) {
    const status = String(v.status_efektif || v.status || '').toLowerCase();
    const available = status === 'tersedia';
    const badge = status === 'tersedia' ? 'badge badge-emerald' : status === 'terpakai' ? 'badge badge-slate' : 'badge badge-rose';
    const label = status === 'tersedia' ? 'Siap dipakai' : status === 'terpakai' ? 'Sudah dipakai' : 'Kedaluwarsa';
    return '<div class="rounded-xl border ' + (available ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200') + ' p-3">' +
      '<div class="flex items-start justify-between gap-2"><div><p class="font-extrabold text-slate-900">' + U.escape(v.nama || 'Voucher') + '</p>' +
        '<p class="text-sm font-bold text-emerald-800">' + U.rupiah(v.nilai) + ' · min. belanja ' + U.rupiah(v.min_belanja) + '</p></div>' +
        '<span class="' + badge + '">' + label + '</span></div>' +
      '<div class="mt-2 flex flex-wrap items-center gap-2">' +
        '<span class="rounded-lg bg-white px-2 py-1 font-mono text-sm font-extrabold text-slate-800">' + U.escape(v.kode || '-') + '</span>' +
        (available ? '<button type="button" class="btn btn-outline btn-sm" data-copy="' + U.escape(v.kode || '') + '"><span data-icon="copy" data-icon-class="w-4 h-4"></span> Salin</button>' : '') +
        (v.berakhir ? '<span class="text-xs font-semibold ' + (available ? 'text-amber-700' : 'text-slate-500') + '">' + U.escape(v.berakhir) + '</span>' : '') +
        (v.nota_pakai ? '<span class="text-xs text-slate-500">Dipakai di ' + U.escape(v.nota_pakai) + '</span>' : '') +
      '</div></div>';
  }

  V.renderAccountVouchers = function () {
    const box = $('accountVouchers');
    if (!box) return;
    const list = state.vouchers || [];
    box.innerHTML = list.length
      ? list.map(function (v) { return voucherCard(v, false); }).join('')
      : '<p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum ada voucher. Tukar poin Anda di halaman Poin Saya.</p>';
    V.bindCopy(box);
  };

  V.renderAccountAlerts = function () {
    const box = $('accountAlerts');
    if (!box) return;
    const list = state.alerts || [];
    box.innerHTML = list.length ? list.map(function (a) {
      const p = App.productById(a.produk_id) || {};
      const status = String(a.status || '').toLowerCase();
      return '<div class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">' +
        '<div class="min-w-0"><p class="truncate text-sm font-bold text-slate-800">' + U.escape(p.nama_produk || a.produk_id) + '</p>' +
          '<p class="text-xs text-slate-500">' + (status === 'diberitahu' ? 'Sudah dikabari lewat WhatsApp' : status === 'tersedia' ? 'Barang sudah tersedia' : 'Menunggu barang masuk') + '</p></div>' +
        '<span class="badge ' + (status === 'menunggu' ? 'badge-amber' : 'badge-emerald') + '">' + (status === 'menunggu' ? 'Menunggu' : 'Siap') + '</span>' +
        '</div>';
    }).join('') : '<p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum ada permintaan kabar stok.</p>';
  };

  V.bindCopy = function (root) {
    (root || document).querySelectorAll('[data-copy]').forEach(function (btn) {
      if (btn._copyBound) return;
      btn._copyBound = true;
      btn.addEventListener('click', function () { U.copy(btn.getAttribute('data-copy')); });
    });
    W.hydrateIcons(root);
  };

  /* ------------------------------ Poin Saya -------------------------------- */
  V.renderPoints = function () {
    const poin = $('ptPoin');
    if (poin) poin.textContent = U.number(state.points);
    const progress = state.pointsProgress || R.nextVoucherProgress(state.points, state.voucherCatalog);
    const progressText = $('ptProgressText');
    if (progressText) {
      progressText.textContent = progress.next
        ? (progress.kurang > 0
          ? 'Kurang ' + U.number(progress.kurang) + ' poin lagi untuk ' + progress.next.nama
          : 'Poin Anda cukup untuk menukar ' + progress.next.nama)
        : 'Belanja untuk mengumpulkan poin.';
    }
    const bar = $('ptProgressBar');
    if (bar) bar.style.width = (progress.persen || 0) + '%';

    const katalog = $('ptKatalog');
    if (katalog) {
      katalog.innerHTML = (state.voucherCatalog || []).filter(function (v) { return v.aktif !== false; })
        .sort(function (a, b) { return Number(a.poin_dibutuhkan) - Number(b.poin_dibutuhkan); })
        .map(function (v) {
          const enough = state.points >= Number(v.poin_dibutuhkan || 0);
          return '<div class="rounded-xl border ' + (enough ? 'border-brand-200 bg-brand-50/40' : 'border-slate-200') + ' p-3">' +
            '<div class="flex items-start justify-between gap-2"><div><p class="text-base font-extrabold text-slate-900">' + U.escape(v.nama) + '</p>' +
              '<p class="text-sm text-slate-600">' + U.rupiah(v.nilai) + ' · min. belanja ' + U.rupiah(v.min_belanja) + ' · berlaku ' + (v.masa_berlaku_hari || 30) + ' hari</p></div>' +
              '<span class="badge ' + (enough ? 'badge-emerald' : 'badge-slate') + '">' + U.number(v.poin_dibutuhkan) + ' poin</span></div>' +
            '<button type="button" class="btn ' + (enough ? 'btn-primary' : 'btn-outline') + ' btn-sm mt-2 w-full" data-redeem-voucher="' + U.escape(v.id) + '"' + (enough ? '' : ' disabled') + '>' +
              '<span data-icon="gift" data-icon-class="w-4 h-4"></span> ' + (enough ? 'Tukar sekarang' : 'Kurang ' + U.number(Number(v.poin_dibutuhkan) - state.points) + ' poin') + '</button></div>';
        }).join('') || '<p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum ada voucher yang bisa ditukar.</p>';
      W.hydrateIcons(katalog);
    }

    const owned = $('ptVouchers');
    if (owned) {
      owned.innerHTML = (state.vouchers || []).length
        ? state.vouchers.map(function (v) { return voucherCard(v, true); }).join('')
        : '<p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum punya voucher. Tukar poin di samping.</p>';
      V.bindCopy(owned);
    }

    const history = $('ptHistory');
    if (history) {
      const logs = (state.poinLog || []).slice(0, 40);
      history.innerHTML = logs.length ? logs.map(function (l) {
        const masuk = String(l.jenis).toLowerCase() === 'masuk';
        return '<div class="flex items-start justify-between gap-2 rounded-xl border border-slate-100 p-2.5">' +
          '<div class="min-w-0"><p class="text-sm font-bold text-slate-800">' + U.escape(l.keterangan || 'Perubahan poin') + '</p>' +
            '<p class="text-xs text-slate-500">' + U.formatDateTime(l.tanggal) + ' · saldo ' + U.number(l.saldo_sesudah) + '</p></div>' +
          '<span class="flex-shrink-0 text-sm font-extrabold ' + (masuk ? 'text-emerald-700' : 'text-rose-700') + '">' + (masuk ? '+' : '−') + U.number(l.jumlah) + '</span>' +
          '</div>';
      }).join('') : '<p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Belum ada riwayat poin. Poin masuk saat pesanan tiba di lokasi.</p>';
    }

    const noProfile = $('ptNoProfile');
    if (noProfile) noProfile.classList.toggle('hidden', !!state.customer);
  };

  /* ------------------------------ Loading/error ---------------------------- */
  V.renderLoading = function () {
    const grid = $('productGrid');
    if (grid) {
      grid.innerHTML = Array.from({ length: 6 }).map(function () {
        return '<div class="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div class="aspect-[4/3] animate-pulse bg-slate-200"></div>' +
          '<div class="space-y-2 p-3"><div class="h-3 w-4/5 animate-pulse rounded bg-slate-200"></div><div class="h-3 w-2/5 animate-pulse rounded bg-slate-200"></div></div></div>';
      }).join('');
    }
    const count = $('productCount');
    if (count) count.textContent = 'Memuat barang…';
  };

  V.renderError = function (message) {
    const grid = $('productGrid');
    const count = $('productCount');
    if (count) count.textContent = 'Gagal memuat data';
    if (!grid) return;
    grid.innerHTML = '<div class="col-span-full rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">' +
      '<div class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-rose-600">' + W.icon('alert-triangle', 'w-6 h-6') + '</div>' +
      '<h3 class="mt-3 text-lg font-extrabold text-rose-900">Data belum bisa dimuat</h3>' +
      '<p class="mt-1 text-sm text-rose-800">' + U.escape(message || 'Periksa koneksi internet Anda.') + '</p>' +
      '<button type="button" id="retryBootstrap" class="btn btn-danger mt-3">Coba Lagi</button></div>';
    const btn = $('retryBootstrap');
    if (btn) btn.addEventListener('click', function () { App.bootstrap(); });
  };

  V.renderAll = function () {
    V.renderHome();
    V.renderPromo();
    V.renderCart();
    V.renderOrders();
    V.renderProfile();
    V.renderPoints();
  };

  App.views = V;
})(window.WGK = window.WGK || {});
