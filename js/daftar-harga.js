/* ==========================================================================
   Daftar Harga — halaman cetak / PDF untuk pemilik dan pelanggan
   Memakai data yang sama dengan toko (mode demo maupun Apps Script).
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const API = W.API;

  const state = {
    products: [],
    categories: [],
    settings: R.mergeSettings(CFG.SETTINGS),
    meta: {},
    search: '',
    category: 'semua',
    loaded: false
  };

  function $(id) { return document.getElementById(id); }

  function productRows() {
    const q = state.search.trim().toLowerCase();
    return state.products.filter(function (p) {
      if (state.category !== 'semua' && String(p.kategori_id) !== String(state.category)) return false;
      if (!q) return true;
      return String(p.nama_produk || '').toLowerCase().indexOf(q) !== -1 ||
        String(p.kategori_nama || '').toLowerCase().indexOf(q) !== -1;
    });
  }

  function priceCell(p) {
    const promo = p.promo && Number(p.harga_efektif) < Number(p.harga_normal);
    if (!promo) {
      return '<span class="font-extrabold text-slate-900">' + U.rupiah(p.harga_efektif) + '</span>';
    }
    return '<div class="flex flex-wrap items-baseline gap-x-1.5">' +
      '<span class="price-promo">' + U.rupiah(p.harga_efektif) + '</span>' +
      '<span class="price-normal">' + U.rupiah(p.harga_normal) + '</span>' +
      (p.promo_badge ? '<span class="promo-badge">' + U.escape(p.promo_badge) + '</span>' : '') +
      '</div>';
  }

  function render() {
    const rows = productRows();
    const body = $('priceListBody');
    const empty = $('priceListEmpty');
    const count = $('priceListCount');
    if (count) count.textContent = rows.length + ' barang';
    if (empty) empty.classList.toggle('hidden', rows.length > 0);
    if (!body) return;

    if (!rows.length) {
      body.innerHTML = '';
      return;
    }

    const groups = {};
    rows.forEach(function (p) {
      const key = p.kategori_id || 'lain';
      if (!groups[key]) groups[key] = { nama: p.kategori_nama || 'Lainnya', items: [] };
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
      group.items.sort(function (a, b) {
        return String(a.nama_produk).localeCompare(String(b.nama_produk), 'id');
      });
      return '<tr class="price-category-row"><td colspan="3">' + U.escape(group.nama) + '</td></tr>' +
        group.items.map(function (p) {
          const out = Number(p.stok) <= 0;
          return '<tr class="' + (out ? 'opacity-60' : '') + '">' +
            '<td><span class="font-bold text-slate-900">' + U.escape(p.nama_produk) + '</span>' +
              (out ? ' <span class="badge badge-rose ml-1">Habis</span>' : '') +
              (p.deskripsi ? '<span class="block text-xs text-slate-500 no-print">' + U.escape(p.deskripsi) + '</span>' : '') +
            '</td>' +
            '<td class="whitespace-nowrap text-slate-600">' + U.escape(p.satuan || 'pcs') + '</td>' +
            '<td class="whitespace-nowrap text-right">' + priceCell(p) + '</td>' +
          '</tr>';
        }).join('');
    }).join('');

    W.hydrateIcons(body);
  }

  function renderMeta() {
    const updated = state.meta.stok_diperbarui || state.meta.server_time;
    const stamp = $('priceUpdated');
    if (stamp) {
      stamp.textContent = updated
        ? 'Harga diperbarui ' + U.formatDateTime(updated)
        : 'Harga terbaru dari toko';
    }
    const ship = $('priceShipping');
    if (ship) {
      const s = state.settings;
      ship.textContent = 'Gratis ongkir untuk belanja minimal ' + U.rupiah(s.min_belanja_gratis_ongkir) +
        ' dalam radius ' + s.radius_gratis_km + ' km. Antar maksimal ' + s.maks_jarak_antar_km + ' km.';
    }
    const addr = $('priceAddress');
    if (addr) addr.textContent = CFG.STORE.alamat + ' · ' + CFG.STORE.jam_buka;
    const addrPrint = $('priceAddressPrint');
    if (addrPrint) addrPrint.textContent = CFG.STORE.alamat + ' · ' + CFG.STORE.jam_buka;
  }

  function fillCategories() {
    const select = $('priceCategory');
    if (!select) return;
    select.innerHTML = '<option value="semua">Semua kategori</option>' +
      state.categories.map(function (c) {
        return '<option value="' + U.escape(c.id) + '">' + U.escape(c.nama_kategori) + '</option>';
      }).join('');
  }

  function setLoading(on) {
    const loading = $('priceLoading');
    if (loading) loading.classList.toggle('hidden', !on);
    const bodyWrap = $('priceTableWrap');
    if (bodyWrap) bodyWrap.classList.toggle('hidden', on);
  }

  async function load() {
    setLoading(true);
    try {
      const data = await API.bootstrap();
      state.products = (data.produk || []).slice();
      state.categories = (data.kategori || []).slice();
      state.settings = R.mergeSettings(Object.assign({}, CFG.SETTINGS, data.pengaturan || {}));
      state.meta = data.meta || {};
      state.loaded = true;
      fillCategories();
      renderMeta();
      render();
      setLoading(false);
    } catch (err) {
      setLoading(false);
      U.errorToast(err.message, load);
    }
  }

  function shareWhatsapp() {
    const url = window.location.href.split('#')[0];
    const shipping = $('priceShipping');
    const text = 'Daftar harga ' + CFG.STORE.nama + ' terbaru:\n' + url +
      (shipping ? '\n\n' + shipping.textContent : '') +
      '\n\nPesan langsung: https://wa.me/' + String(CFG.STORE.whatsapp || '').replace(/\D/g, '');
    window.open(R.whatsappLink('', text), '_blank', 'noopener');
  }

  function syncFontButtons() {
    const size = U.getFontScale();
    document.querySelectorAll('[data-font]').forEach(function (btn) {
      const active = Number(btn.getAttribute('data-font')) === size;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function bind() {
    document.addEventListener('click', function (e) {
      const fontBtn = e.target.closest('[data-font]');
      if (fontBtn) {
        U.applyFontScale(Number(fontBtn.getAttribute('data-font')));
        syncFontButtons();
        return;
      }
      if (e.target.closest('[data-print]')) {
        window.print();
        return;
      }
      if (e.target.closest('[data-share-wa]')) {
        shareWhatsapp();
      }
    });

    const search = $('priceSearch');
    if (search) {
      search.addEventListener('input', U.debounce(function () {
        state.search = search.value || '';
        render();
      }, 180));
    }
    const category = $('priceCategory');
    if (category) {
      category.addEventListener('change', function () {
        state.category = category.value || 'semua';
        render();
      });
    }
  }

  function init() {
    U.initFontScale();
    U.initUI();
    syncFontButtons();
    bind();
    renderMeta();
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.WGK = window.WGK || {});
