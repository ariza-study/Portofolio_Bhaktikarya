/* ==========================================================================
   Storefront — checkout
   --------------------------------------------------------------------------
   Semua pratinjau di sini hanya untuk tampilan. Server tetap menghitung ulang
   harga efektif, diskon, voucher, ongkir, dan total saat pesanan dibuat.
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const U = W.U;
  const R = W.Rules;
  const App = W.App;
  const API = W.API;
  const state = App.state;
  const C = App.checkout;

  const $ = function (id) { return document.getElementById(id); };

  function checkoutState() {
    if (!state.checkout) {
      state.checkout = {
        metode: 'antar',
        location: null,
        village: (CFG.STORE && CFG.STORE.kelurahan) || 'Cilangkap',
        voucherKode: '',
        kodePromo: '',
        kodePromoDiskon: 0,
        ongkir: 0,
        jarak: null,
        jarakInput: null,
        bankPilihan: 'BCA',
        ewalletPilihan: 'GOPAY',
        quote: null,
        requestId: '',
        submitting: false
      };
    }
    if (!state.checkout.form) {
      state.checkout.form = {
        nama: state.profile.nama_lengkap || '',
        telepon: state.profile.telepon || '',
        alamat: state.profile.alamat || '',
        kelurahan: state.profile.kelurahan || state.checkout.village || CFG.STORE.kelurahan,
        metode_bayar: 'qris',
        catatan: ''
      };
    }
    if (!state.checkout.bankPilihan) state.checkout.bankPilihan = 'BCA';
    if (!state.checkout.ewalletPilihan) state.checkout.ewalletPilihan = 'GOPAY';
    if (!state.checkout.location) state.checkout.location = null;
    return state.checkout;
  }

  function zoneFor(name) {
    const key = String(name || '').trim();
    const zones = (state.zones || []).filter(function (z) { return z.aktif !== false; });
    return zones.find(function (z) { return String(z.kelurahan) === key; }) ||
      zones.find(function (z) { return String(z.kelurahan).toLowerCase() === 'lainnya'; }) ||
      null;
  }

  function voucherCatalogFor(voucher) {
    if (!voucher) return {};
    return (state.voucherCatalog || []).find(function (c) {
      return String(c.id) === String(voucher.katalog_id);
    }) || {
      id: voucher.katalog_id,
      nama: voucher.nama,
      tipe: voucher.tipe,
      nilai: voucher.nilai,
      min_belanja: voucher.min_belanja,
      aktif: voucher.aktif !== false
    };
  }

  function availableVouchers() {
    const now = new Date();
    return (state.vouchers || []).filter(function (v) {
      const status = String(v.status_efektif || v.status || '').toLowerCase();
      if (status !== 'tersedia') return false;
      if (v.tgl_kedaluwarsa && !R.isActiveWindow('', v.tgl_kedaluwarsa, now)) return false;
      return true;
    });
  }

  function computeVoucher(subtotalAfterPromo) {
    const co = checkoutState();
    const code = String(co.voucherKode || '').trim().toUpperCase();
    if (!code) return { diskon: 0, voucher: null, alasan: '' };
    const voucher = availableVouchers().find(function (v) {
      return String(v.kode || '').toUpperCase() === code;
    });
    if (!voucher) {
      return { diskon: 0, voucher: null, alasan: 'Voucher tidak ditemukan atau sudah tidak berlaku.' };
    }
    const check = R.validateVoucher({
      voucher: voucher,
      katalog: voucherCatalogFor(voucher),
      subtotal_setelah_promo: subtotalAfterPromo,
      customerId: state.customer ? state.customer.id : voucher.pelanggan_id,
      now: new Date()
    });
    if (!check.ok) return { diskon: 0, voucher: voucher, alasan: check.alasan };
    return { diskon: check.diskon, voucher: voucher, alasan: '' };
  }

  function computeKode(subtotalAfterPromo, voucherDiskon) {
    const co = checkoutState();
    const code = String(co.kodePromo || '').trim().toUpperCase();
    if (!code) return { diskon: 0, kode: null, alasan: '' };
    const check = R.validatePromoCode({
      kode: code,
      daftar: state.kodePromoList || [],
      subtotal_setelah_promo: subtotalAfterPromo,
      now: new Date()
    });
    if (!check.ok) return { diskon: 0, kode: null, alasan: check.alasan };
    return {
      diskon: Math.max(0, Math.min(subtotalAfterPromo - voucherDiskon, check.diskon)),
      kode: check.kode_promo,
      alasan: ''
    };
  }

  function computeQuote() {
    const co = checkoutState();
    const base = App.totals();
    const zone = zoneFor(co.form.kelurahan || state.profile.kelurahan || co.village);
    let ship;
    if (co.metode === 'ambil') {
      ship = {
        metode: 'ambil', ongkir: 0, gratis: true, jarak_km: null,
        kurang_belanja: 0, gratis_potensi: false, alasan: 'Ambil di toko, tidak ada ongkir.',
        sumber_jalan: 'ambil', zona: null
      };
    } else {
      let manualDist = null;
      if (co.jarakInput !== null && co.jarakInput !== undefined && co.jarakInput !== '') {
        manualDist = Math.max(0, Number(co.jarakInput));
      } else if ($('coJarakInput') && $('coJarakInput').value.trim() !== '') {
        manualDist = Math.max(0, parseFloat($('coJarakInput').value) || 0);
        co.jarakInput = manualDist;
      }

      if (manualDist !== null) {
        const radius = (state.settings && state.settings.radius_gratis_km) || 2;
        const rate = (state.settings && state.settings.tarif_per_km) || 5000;
        const ongkir = manualDist <= radius ? 0 : Math.ceil(manualDist - radius) * rate;
        ship = {
          metode: 'antar',
          ongkir: ongkir,
          gratis: ongkir === 0,
          jarak_km: manualDist,
          kurang_belanja: 0,
          gratis_potensi: manualDist <= radius,
          alasan: manualDist <= radius
            ? 'Gratis ongkir: jarak ' + manualDist + ' km (≤ ' + radius + ' km).'
            : 'Jarak ' + manualDist + ' km (melebihi ' + radius + ' km dikenakan Rp ' + rate + '/km).',
          sumber_jarak: 'manual',
          zona: zone
        };
      } else {
        ship = R.quoteShipping({
          metode: 'antar',
          lat: co.location ? co.location.lat : null,
          lng: co.location ? co.location.lng : null,
          zona: zone,
          subtotal_setelah_promo: base.subtotal_setelah_promo,
          settings: state.settings
        });
        ship.zona = zone;
        if (ship.jarak_km !== null && ship.jarak_km !== undefined) {
          const radius = (state.settings && state.settings.radius_gratis_km) || 2;
          const rate = (state.settings && state.settings.tarif_per_km) || 5000;
          ship.ongkir = ship.jarak_km <= radius ? 0 : Math.ceil(ship.jarak_km - radius) * rate;
          ship.gratis = ship.ongkir === 0;
          if ($('coJarakInput') && !$('coJarakInput').value) {
            $('coJarakInput').value = ship.jarak_km;
          }
        }
      }
    }
    const voucher = computeVoucher(base.subtotal_setelah_promo);
    const kode = computeKode(base.subtotal_setelah_promo, voucher.diskon);
    const totals = R.totals({
      lines: base.lines,
      voucher_diskon: voucher.diskon,
      kode_diskon: kode.diskon,
      ongkir: ship.ongkir
    });
    const result = {
      base: base,
      ship: ship,
      voucher: voucher,
      kode: kode,
      totals: totals,
      zone: zone
    };
    co.quote = result;
    co.ongkir = totals.ongkir;
    co.jarak = ship.jarak_km;
    return result;
  }

  function formatKm(value) {
    if (value === null || value === undefined || value === '') return '-';
    return String(value).replace('.', ',') + ' km';
  }

  function fillForm() {
    const co = checkoutState();
    const f = co.form;
    if (!$('coNama')) return;
    const map = {
      coNama: f.nama,
      coTelepon: f.telepon,
      coAlamat: f.alamat,
      coCatatan: f.catatan
    };
    Object.keys(map).forEach(function (id) {
      const el = $(id);
      if (!el) return;
      if (document.activeElement !== el) el.value = map[id] || '';
    });
    const kel = $('coKelurahan');
    if (kel) {
      if (!kel.options.length) App.setupVillageOptions();
      if (document.activeElement !== kel) kel.value = f.kelurahan || CFG.STORE.kelurahan;
    }
    const bayar = $('coMetodeBayar');
    if (bayar) bayar.value = f.metode_bayar || 'cod';
    const antar = $('coMetodeAntar');
    const ambil = $('coMetodeAmbil');
    if (antar) antar.checked = co.metode !== 'ambil';
    if (ambil) ambil.checked = co.metode === 'ambil';
  }

  function renderMethodCards() {
    const co = checkoutState();
    const antarCard = $('coAntarCard');
    const ambilCard = $('coAmbilCard');
    const fields = $('coAntarFields');
    const antar = co.metode !== 'ambil';
    if (antarCard) {
      antarCard.classList.toggle('border-brand-600', antar);
      antarCard.classList.toggle('bg-brand-50/60', antar);
      antarCard.classList.toggle('border-slate-200', !antar);
      antarCard.classList.toggle('bg-white', !antar);
    }
    if (ambilCard) {
      ambilCard.classList.toggle('border-brand-600', !antar);
      ambilCard.classList.toggle('bg-brand-50/60', !antar);
      ambilCard.classList.toggle('border-slate-200', antar);
      ambilCard.classList.toggle('bg-white', antar);
    }
    if (fields) fields.classList.toggle('hidden', !antar);
  }

  function renderLocation(quote) {
    const co = checkoutState();
    const info = $('coLocationInfo');
    const maps = $('coMapsLink');
    const zones = state.zones || [];
    if (maps) {
      if (co.location) {
        maps.href = U.gmapsLink(co.location.lat, co.location.lng);
        maps.classList.remove('hidden');
      } else {
        const z = zoneFor(co.form.kelurahan) || zones[0];
        if (z && z.lat !== undefined && z.lng !== undefined) {
          maps.href = U.gmapsLink(z.lat, z.lng);
          maps.classList.remove('hidden');
        } else if (CFG.STORE.maps) {
          maps.href = CFG.STORE.maps;
          maps.classList.remove('hidden');
        } else {
          maps.classList.add('hidden');
        }
      }
    }
    if (!info) return;
    if (co.metode === 'ambil') {
      info.className = 'mt-2 text-sm font-semibold text-slate-600';
      info.textContent = 'Ambil di ' + CFG.STORE.nama + ' — ' + CFG.STORE.alamat;
      return;
    }
    if (co.location) {
      if (quote.ship.di_luar_area) {
        info.className = 'mt-2 text-sm font-extrabold text-rose-700';
        info.textContent = 'Jarak ' + formatKm(quote.ship.jarak_km) + ' melebihi batas antar ' +
          formatKm(state.settings.maks_jarak_antar_km) + '. Pilih "Ambil di Toko".';
      } else {
        info.className = 'mt-2 text-sm font-semibold text-emerald-800';
        info.textContent = 'Lokasi terdeteksi. Jarak ke toko ± ' + formatKm(quote.ship.jarak_km) + '.';
      }
      return;
    }
    const zona = quote.zone;
    if (quote.ship.di_luar_area) {
      info.className = 'mt-2 text-sm font-extrabold text-rose-700';
      info.textContent = 'Perkiraan jarak ' + formatKm(quote.ship.jarak_km) +
        ' melebihi batas antar ' + formatKm(state.settings.maks_jarak_antar_km) + '. Pilih "Ambil di Toko".';
    } else if (zona) {
      info.className = 'mt-2 text-sm font-semibold text-slate-600';
      info.textContent = 'Belum ada lokasi GPS. Jarak memakai perkiraan kelurahan ' +
        zona.kelurahan + ' ± ' + formatKm(zona.jarak_km) + '. Tekan tombol lokasi untuk lebih akurat.';
    } else {
      info.className = 'mt-2 text-sm font-semibold text-amber-800';
      info.textContent = 'Lokasi antar belum diketahui. Pilih kelurahan atau tekan "Gunakan Lokasi Saya".';
    }
  }

  function renderVoucherOptions() {
    const co = checkoutState();
    const select = $('coVoucher');
    const note = $('coVoucherNote');
    if (!select) return;
    const list = availableVouchers();
    if (!list.length) {
      select.innerHTML = '<option value="">Belum ada voucher tersedia</option>';
      select.disabled = true;
      if (co.voucherKode) co.voucherKode = '';
      if (note) {
        note.textContent = state.customer
          ? 'Tukar poin Anda di halaman Poin Saya untuk mendapat voucher.'
          : 'Isi nomor WhatsApp di Akun lalu tukar poin menjadi voucher.';
      }
      return;
    }
    select.disabled = false;
    const current = String(co.voucherKode || '');
    select.innerHTML = '<option value="">Tidak pakai voucher</option>' + list.map(function (v) {
      const min = Number(v.min_belanja || 0);
      return '<option value="' + U.escape(v.kode) + '">' + U.escape(v.nama || 'Voucher') +
        ' — potongan ' + U.rupiah(v.nilai) + (min ? ' (min. ' + U.rupiah(min) + ')' : '') +
        '</option>';
    }).join('');
    select.value = list.some(function (v) { return String(v.kode) === current; }) ? current : '';
    if (!select.value) co.voucherKode = '';
    if (note && !co.voucherKode) {
      note.textContent = 'Voucher hanya bisa dipakai satu kali dan tidak bisa digabung.';
    }
  }

  function renderStockWarning() {
    const box = $('coStockWarning');
    if (!box) return;
    const notes = (state.cartNotes || []).slice();
    const missing = (state.cart || []).filter(function (item) {
      const p = App.productById(item.produk_id);
      return !p || Number(item.jumlah) > Number(p.stok);
    });
    if (missing.length && !notes.length) {
      notes.push('Ada perubahan stok. Jumlah barang di keranjang sudah disesuaikan.');
    }
    box.innerHTML = notes.map(function (n) {
      return '<div class="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">' +
        '<span data-icon="alert-triangle" data-icon-class="w-4 h-4 flex-shrink-0"></span><span>' + U.escape(n) + '</span></div>';
    }).join('');
    W.hydrateIcons(box);
  }

  function renderItems() {
    const box = $('coItems');
    const poin = $('coPoinEstimasi');
    if (!box) return;
    const totals = App.totals();
    box.innerHTML = totals.lines.map(function (line) {
      return '<div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-2 last:border-0 last:pb-0">' +
        '<div class="min-w-0"><p class="line-clamp-2 text-sm font-bold leading-snug text-slate-800">' + U.escape(line.nama_produk) + '</p>' +
          '<p class="text-xs text-slate-500">' + line.jumlah + ' × ' + U.rupiah(line.harga_efektif) +
          (line.diskon_promo > 0 ? ' · <span class="font-semibold text-emerald-700">promo</span>' : '') + '</p></div>' +
        '<span class="flex-shrink-0 text-sm font-extrabold text-slate-900">' + U.rupiah(line.subtotal) + '</span></div>';
    }).join('') || '<p class="text-sm text-slate-500">Keranjang kosong.</p>';
    if (poin) {
      const base = Math.max(0, totals.total - 0);
      const estimate = R.pointsFor(base, state.settings.poin_per_rupiah);
      poin.textContent = U.number(estimate) + ' poin';
    }
  }

  function renderSummary(quote) {
    const t = quote.totals;
    const set = function (id, text) {
      const el = $(id);
      if (el) el.textContent = text;
    };
    set('coSubtotal', U.rupiah(t.subtotal));
    set('coDiskonPromo', '-' + U.rupiah(t.diskon_promo));
    set('coDiskonVoucher', '-' + U.rupiah(t.voucher_diskon));
    set('coDiskonKode', '-' + U.rupiah(t.kode_diskon));
    const kodeRow = $('coKodeRow');
    if (kodeRow) kodeRow.classList.toggle('hidden', !quote.kode.kode);

    const ongkirLabel = $('coOngkirLabel');
    if (ongkirLabel) {
      if (quote.ship.metode === 'ambil') {
        ongkirLabel.textContent = 'Ongkos Kirim (Ambil di Toko)';
      } else if (quote.ship.jarak_km != null) {
        ongkirLabel.textContent = 'Ongkos Kirim (Jarak ' + quote.ship.jarak_km + ' KM)';
      } else {
        ongkirLabel.textContent = 'Ongkos Kirim';
      }
    }

    set('coOngkir', (quote.ship.gratis || t.ongkir === 0) && quote.ship.metode === 'antar' && !quote.ship.di_luar_area
      ? 'Gratis (Rp 0)'
      : U.rupiah(t.ongkir));
    set('coTotal', U.rupiah(t.total_bayar));

    const ringkas = $('coRingkas');
    if (ringkas) {
      if (quote.ship.metode === 'ambil') {
        ringkas.textContent = 'Ambil di toko — ongkir Rp 0.';
      } else if (quote.ship.di_luar_area) {
        ringkas.textContent = 'Di luar area antar. Pilih "Ambil di Toko" untuk melanjutkan.';
      } else {
        ringkas.textContent = 'Diantar (Jarak ' + formatKm(quote.ship.jarak_km) + ')' +
          (quote.ship.gratis || quote.ship.ongkir === 0 ? ' — Gratis Ongkir.' : ' — Ongkos Kirim ' + U.rupiah(quote.ship.ongkir) + '.');
      }
    }

    const wrap = $('coFreeProgressWrap');
    const text = $('coFreeText');
    const bar = $('coFreeProgress');
    if (wrap && text && bar) {
      const show = quote.ship.metode === 'antar' && !quote.ship.di_luar_area &&
        quote.ship.gratis_potensi && !quote.ship.gratis;
      wrap.classList.toggle('hidden', !show);
      if (show) {
        const prog = R.freeShippingProgress(quote.base.subtotal_setelah_promo, state.settings);
        text.textContent = 'Belanja ' + U.rupiah(prog.kurang) + ' lagi untuk gratis ongkir (radius ' +
          formatKm(state.settings.radius_gratis_km) + ').';
        bar.style.width = (prog.persen || 0) + '%';
      }
    }

    const poin = $('coPoinEstimasi');
    if (poin) {
      const base = Math.max(0, t.total_bayar - t.ongkir);
      poin.textContent = U.number(R.pointsFor(base, state.settings.poin_per_rupiah)) + ' poin';
    }
  }

  function renderPaymentPanel() {
    const co = checkoutState();
    const curMethod = co.form.metode_bayar || 'qris';
    document.querySelectorAll('.pay-method-btn').forEach(function (btn) {
      const val = btn.getAttribute('data-pay-val');
      const active = val === curMethod;
      btn.classList.toggle('active', active);
      btn.classList.toggle('border-brand-600', active);
      btn.classList.toggle('bg-brand-50/70', active);
      btn.classList.toggle('text-brand-900', active);
      btn.classList.toggle('border-slate-200', !active);
      btn.classList.toggle('bg-white', !active);
      btn.classList.toggle('text-slate-800', !active);
    });

    ['qris', 'transfer', 'ewallet', 'cod'].forEach(function (m) {
      const panel = $('coPayPanel-' + m);
      if (panel) panel.classList.toggle('hidden', curMethod !== m);
    });

    // Update bank info
    const curBank = co.bankPilihan || 'BCA';
    const bankData = (U.BANK_ACCOUNTS || []).find(function (b) { return b.code === curBank; }) || (U.BANK_ACCOUNTS && U.BANK_ACCOUNTS[0]);
    if (bankData) {
      const n = $('coBankNama'); if (n) n.textContent = bankData.name;
      const no = $('coBankNomor'); if (no) no.textContent = bankData.nomor;
      const an = $('coBankAn'); if (an) an.textContent = bankData.atas_nama;
    }
    document.querySelectorAll('.bank-pill-btn').forEach(function (btn) {
      const active = btn.getAttribute('data-bank') === curBank;
      btn.classList.toggle('active', active);
      btn.classList.toggle('border-brand-700', active);
      btn.classList.toggle('text-brand-900', active);
      btn.classList.toggle('border-slate-200', !active);
      btn.classList.toggle('text-slate-600', !active);
    });

    // Update ewallet info
    const curWallet = co.ewalletPilihan || 'GOPAY';
    const walletData = (U.EWALLETS || []).find(function (w) { return w.code === curWallet; }) || (U.EWALLETS && U.EWALLETS[0]);
    if (walletData) {
      const n = $('coWalletNama'); if (n) n.textContent = walletData.name;
      const no = $('coWalletNomor'); if (no) no.textContent = walletData.nomor;
      const an = $('coWalletAn'); if (an) an.textContent = walletData.atas_nama;
    }
    document.querySelectorAll('.wallet-pill-btn').forEach(function (btn) {
      const active = btn.getAttribute('data-wallet') === curWallet;
      btn.classList.toggle('active', active);
      btn.classList.toggle('border-brand-700', active);
      btn.classList.toggle('text-brand-900', active);
      btn.classList.toggle('border-slate-200', !active);
      btn.classList.toggle('text-slate-600', !active);
    });
  }

  function renderMessages(quote) {
    const co = checkoutState();
    const note = $('coVoucherNote');
    if (note) {
      if (quote.voucher.alasan) {
        note.className = 'field-hint text-rose-600 font-semibold';
        note.textContent = quote.voucher.alasan;
      } else if (co.voucherKode) {
        note.className = 'field-hint text-emerald-700 font-semibold';
        note.textContent = 'Voucher terpasang: potongan ' + U.rupiah(quote.totals.voucher_diskon) + '.';
      } else {
        note.className = 'field-hint';
      }
    }
    const promoNote = $('coPromoNote');
    if (promoNote) {
      if (quote.kode.alasan) {
        promoNote.className = 'field-hint text-rose-600 font-semibold';
        promoNote.textContent = quote.kode.alasan;
      } else if (quote.kode.kode) {
        promoNote.className = 'field-hint text-emerald-700 font-semibold';
        promoNote.textContent = 'Kode ' + quote.kode.kode.kode + ' terpasang: potongan ' + U.rupiah(quote.totals.kode_diskon) + '.';
      } else {
        promoNote.className = 'field-hint';
        promoNote.textContent = 'Kode promo dari toko, berbeda dengan voucher poin.';
      }
    }

    const warning = $('coStoreWarning');
    if (warning) {
      const open = App.storeOpen();
      const isOpen = state.meta.toko_buka === undefined ? open.buka : !!state.meta.toko_buka;
      warning.classList.toggle('hidden', isOpen);
      warning.textContent = state.meta.toko_pesan || open.pesan ||
        'Toko sedang tutup. Pesanan tetap dicatat dan diproses saat toko buka.';
    }
  }

  function submitBlockedReason(quote) {
    if (!state.cart.length) return 'Keranjang belanja masih kosong.';
    if (quote.ship.di_luar_area) return 'Jarak antar di luar area. Pilih "Ambil di Toko" atau hubungi toko.';
    if (quote.ship.butuh_lokasi) return 'Pilih kelurahan atau tekan "Gunakan Lokasi Saya" untuk menghitung ongkir.';
    if (quote.voucher.alasan) return quote.voucher.alasan;
    if (quote.kode.alasan) return quote.kode.alasan;
    return '';
  }

  C.render = function () {
    if (!$('view-checkout')) return;
    const co = checkoutState();
    if (!state.cart.length) {
      const box = $('coItems');
      if (box) box.innerHTML = '<p class="text-sm text-slate-500">Keranjang kosong. Pilih barang dulu, ya.</p>';
      return;
    }
    App.setupVillageOptions();
    fillForm();
    renderMethodCards();
    renderStockWarning();
    renderItems();
    const quote = computeQuote();
    renderLocation(quote);
    renderVoucherOptions();
    renderPaymentPanel();
    renderSummary(quote);
    renderMessages(quote);

    const kodeInput = $('coKodePromo');
    if (kodeInput && document.activeElement !== kodeInput) kodeInput.value = co.kodePromo || '';

    const submit = $('coSubmitBtn');
    if (submit) {
      const blocked = submitBlockedReason(quote);
      submit.disabled = !!blocked || co.submitting;
      submit.title = blocked || '';
    }
  };

  /* --------------------------- Form & events ------------------------------- */
  function syncFormFromInputs() {
    const co = checkoutState();
    const f = co.form;
    f.nama = ($('coNama') || {}).value || '';
    f.telepon = ($('coTelepon') || {}).value || '';
    f.alamat = ($('coAlamat') || {}).value || '';
    f.kelurahan = ($('coKelurahan') || {}).value || f.kelurahan || CFG.STORE.kelurahan;
    f.metode_bayar = ($('coMetodeBayar') || {}).value || f.metode_bayar || 'qris';
    f.catatan = ($('coCatatan') || {}).value || '';
  }

  function buildPayload() {
    const co = checkoutState();
    const f = co.form;
    const quote = computeQuote();
    const zone = quote.zone || {};
    return {
      request_id: App.requestId(),
      pelanggan: {
        nama_lengkap: String(f.nama || '').trim(),
        telepon: U.normalizePhone(f.telepon || ''),
        alamat: String(f.alamat || '').trim(),
        kelurahan: f.kelurahan || CFG.STORE.kelurahan,
        kecamatan: zone.kecamatan || CFG.STORE.kecamatan
      },
      items: state.cart.map(function (x) { return { produk_id: x.produk_id, jumlah: Number(x.jumlah) }; }),
      metode_kirim: co.metode,
      metode_bayar: f.metode_bayar || 'qris',
      bank_pilihan: co.bankPilihan || 'BCA',
      ewallet_pilihan: co.ewalletPilihan || 'GOPAY',
      jarak_km: quote.ship.jarak_km != null ? quote.ship.jarak_km : (co.jarakInput != null ? Number(co.jarakInput) : ''),
      ongkir: quote.totals.ongkir,
      voucher_kode: quote.voucher.voucher ? quote.voucher.voucher.kode : '',
      kode_promo: quote.kode.kode ? quote.kode.kode.kode : '',
      catatan: String(f.catatan || '').slice(0, 500),
      lat: co.location ? co.location.lat : '',
      lng: co.location ? co.location.lng : '',
      store_nama: CFG.STORE.nama
    };
  }

  function validateForm(quote) {
    const co = checkoutState();
    const f = co.form;
    if (!String(f.nama || '').trim()) {
      U.toast('Nama penerima belum diisi.', 'warning');
      const el = $('coNama');
      if (el) el.focus();
      return false;
    }
    if (!U.phoneOk(f.telepon)) {
      U.toast('Nomor WhatsApp belum valid. Contoh: 081234567890.', 'warning');
      const el = $('coTelepon');
      if (el) el.focus();
      return false;
    }
    if (co.metode === 'antar' && !String(f.alamat || '').trim()) {
      U.toast('Alamat pengiriman wajib diisi untuk pesanan antar.', 'warning');
      const el = $('coAlamat');
      if (el) el.focus();
      return false;
    }
    const blocked = submitBlockedReason(quote);
    if (blocked) {
      U.toast(blocked, 'warning');
      return false;
    }
    return true;
  }

  async function submitOrder() {
    const co = checkoutState();
    if (co.submitting) return null;
    syncFormFromInputs();
    const quote = computeQuote();
    if (validateForm(quote)) {
      // lanjut
    } else {
      return null;
    }

    const btn = $('coSubmitBtn');
    co.submitting = true;
    U.setLoading(btn, true, 'Menyimpan pesanan...');
    const submitWa = $('coWaBtn');
    if (submitWa) submitWa.disabled = true;

    try {
      const result = await API.checkout(buildPayload());
      state.lastOrder = result;
      App.saveProfileLocal({
        nama_lengkap: co.form.nama,
        telepon: co.form.telepon,
        alamat: co.form.alamat,
        kelurahan: co.form.kelurahan,
        kecamatan: (quote.zone || {}).kecamatan || CFG.STORE.kecamatan
      });
      state.cart = [];
      state.cartNotes = [];
      co.voucherKode = '';
      co.kodePromo = '';
      co.kodePromoDiskon = 0;
      co.location = null;
      co.submitting = false;
      App.persistCart();
      App.invalidateRequest();
      App.views.renderCart();
      App.updateCartBadge();
      App.go('pesanan', { noScroll: true });
      renderSuccess(result);
      U.openModal('successModal');
      App.refreshCatalog(true);
      App.loadProfile(false);
      return result;
    } catch (err) {
      if (err && err.code === 'DI_LUAR_AREA') {
        const pick = await U.confirm({
          title: 'Di luar area antar',
          message: err.message + ' Mau pakai Ambil di Toko sekarang?',
          confirmText: 'Ya, ambil di toko',
          cancelText: 'Nanti',
          icon: 'truck'
        });
        if (pick) {
          state.checkout.metode = 'ambil';
          const ambil = $('coMetodeAmbil');
          if (ambil) ambil.checked = true;
          C.render();
          U.toast('Ongkir dihapus. Pesanan akan diambil di toko.', 'info');
        } else {
          U.errorToast(err.message, function () { handleSubmit(false); });
        }
      } else {
        U.errorToast(err.message, function () { handleSubmit(false); });
      }
      return null;
    } finally {
      co.submitting = false;
      U.setLoading(btn, false);
      if (submitWa) submitWa.disabled = false;
      const submit = $('coSubmitBtn');
      if (submit) submit.disabled = !state.cart.length;
    }
  }

  function orderWaText(order) {
    const lines = (order.items || []).map(function (it) {
      return '- ' + it.nama_produk + ' ×' + it.jumlah + ' = ' + U.rupiah(it.subtotal || (it.harga_satuan * it.jumlah));
    });
    const rows = [
      'Halo ' + CFG.STORE.nama + ', saya ingin pesan:',
      '',
      'Nomor nota: ' + order.nota_id,
      '',
      lines.join('\n'),
      '',
      'Subtotal: ' + U.rupiah(order.subtotal),
      'Diskon promo: -' + U.rupiah(order.diskon_promo)
    ];
    if (order.voucher_diskon) rows.push('Voucher (' + order.voucher_kode + '): -' + U.rupiah(order.voucher_diskon));
    if (order.diskon_kode) rows.push('Kode promo (' + order.kode_promo + '): -' + U.rupiah(order.diskon_kode));
    const ongkirLabel = order.jarak_km ? 'Ongkos Kirim (Jarak ' + order.jarak_km + ' KM)' : 'Ongkir';
    rows.push(ongkirLabel + ': ' + (order.ongkir_gratis || order.ongkir === 0 ? 'Gratis (Rp 0)' : U.rupiah(order.ongkir)));
    rows.push('Total Bayar: ' + U.rupiah(order.total_bayar));
    rows.push('');
    rows.push('Cara terima: ' + (String(order.metode_kirim).toLowerCase() === 'ambil' ? 'Ambil di toko' : 'Diantar'));
    rows.push('Metode Bayar: ' + U.paymentLabel(order.metode_asal || order.metode_bayar));
    if (order.pelanggan && order.pelanggan.alamat) rows.push('Alamat: ' + order.pelanggan.alamat);
    if (order.catatan) rows.push('Catatan: ' + order.catatan);
    rows.push('');
    rows.push('Mohon dikonfirmasi. Terima kasih.');
    return rows.join('\n');
  }

  function waLinkFor(order) {
    return R.whatsappLink(CFG.STORE.whatsapp, orderWaText(order));
  }

  async function handleSubmit(openWa) {
    const co = checkoutState();
    if (co.submitting) return;
    let win = null;
    if (openWa) {
      try { win = window.open('', '_blank'); } catch (e) { win = null; }
    }
    const order = await submitOrder();
    if (!order) {
      if (win && !win.closed) win.close();
      return;
    }
    if (openWa) {
      const link = waLinkFor(order);
      if (win && !win.closed) {
        win.location.href = link;
        U.toast('Pesanan tercatat. WhatsApp dibuka untuk konfirmasi.', 'success');
      } else {
        U.toast('Pesanan tercatat. Tekan tombol WhatsApp di halaman pesanan.', 'info');
      }
    }
  }

  function applyKodePromo() {
    const input = $('coKodePromo');
    const kode = String((input && input.value) || '').trim().toUpperCase();
    const co = checkoutState();
    if (!kode) {
      co.kodePromo = '';
      C.render();
      U.toast('Kode promo dikosongkan.', 'info');
      return;
    }
    const base = App.totals();
    const voucher = computeVoucher(base.subtotal_setelah_promo);
    const check = R.validatePromoCode({
      kode: kode,
      daftar: state.kodePromoList || [],
      subtotal_setelah_promo: base.subtotal_setelah_promo,
      now: new Date()
    });
    if (!check.ok) {
      co.kodePromo = '';
      C.render();
      if (input) input.value = kode;
      U.toast(check.alasan, 'warning', 'Kode promo belum bisa dipakai');
      return;
    }
    co.kodePromo = kode;
    const diskon = Math.max(0, Math.min(base.subtotal_setelah_promo - voucher.diskon, check.diskon));
    co.kodePromoDiskon = diskon;
    C.render();
    if (input) input.value = kode;
    U.toast('Kode promo terpasang. Hemat ' + U.rupiah(diskon) + '.', 'success');
  }

  function useMyLocation() {
    const btn = $('coLocationBtn');
    const info = $('coLocationInfo');
    if (!navigator.geolocation) {
      U.toast('Perangkat ini tidak mendukung lokasi. Silakan pilih kelurahan.', 'error');
      return;
    }
    U.setLoading(btn, true, 'Mencari lokasi...');
    if (info) {
      info.className = 'mt-2 text-sm font-semibold text-slate-600';
      info.textContent = 'Sedang mencari lokasi Anda...';
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
      const co = checkoutState();
      co.location = {
        lat: Number(pos.coords.latitude),
        lng: Number(pos.coords.longitude),
        akurasi: Number(pos.coords.accuracy || 0)
      };
      U.setLoading(btn, false);
      C.render();
      U.toast('Lokasi ditemukan. Ongkir dihitung ulang.', 'success');
    }, function (err) {
      U.setLoading(btn, false);
      const message = err && err.code === 1
        ? 'Izin lokasi ditolak. Pilih kelurahan di atas untuk menghitung ongkir.'
        : err && err.code === 3
          ? 'Pencarian lokasi terlalu lama. Coba lagi atau pilih kelurahan.'
          : 'Lokasi tidak tersedia. Pilih kelurahan di atas.';
      if (info) {
        info.className = 'mt-2 text-sm font-semibold text-rose-700';
        info.textContent = message;
      }
      U.errorToast(message, function () { useMyLocation(); });
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }

  C.bindCheckoutEvents = function () {
    const co = checkoutState();
    const back = $('coBackBtn');
    if (back) back.addEventListener('click', function () { App.go('keranjang'); });

    ['coNama', 'coTelepon', 'coAlamat', 'coCatatan'].forEach(function (id) {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', function () {
        syncFormFromInputs();
        if (id === 'coAlamat') {
          const quote = computeQuote();
          renderLocation(quote);
        }
      });
    });

    const kel = $('coKelurahan');
    if (kel) {
      kel.addEventListener('change', function () {
        co.location = null;
        co.form.kelurahan = kel.value;
        const zone = zoneFor(kel.value);
        if (zone) co.form.kecamatan = zone.kecamatan;
        C.render();
      });
    }

    const bayar = $('coMetodeBayar');
    if (bayar) bayar.addEventListener('change', function () {
      co.form.metode_bayar = bayar.value;
    });

    document.querySelectorAll('input[name="coMetode"]').forEach(function (input) {
      input.addEventListener('change', function () {
        co.metode = input.value === 'ambil' ? 'ambil' : 'antar';
        C.render();
      });
    });

    const loc = $('coLocationBtn');
    if (loc) loc.addEventListener('click', useMyLocation);

    const voucher = $('coVoucher');
    if (voucher) voucher.addEventListener('change', function () {
      co.voucherKode = voucher.value || '';
      C.render();
      if (co.voucherKode) {
        const quote = computeQuote();
        if (quote.voucher.alasan) U.toast(quote.voucher.alasan, 'warning');
        else U.toast('Voucher terpasang. Potongan ' + U.rupiah(quote.totals.voucher_diskon) + '.', 'success');
      }
    });

    const apply = $('coApplyKode');
    if (apply) apply.addEventListener('click', applyKodePromo);
    const kodeInput = $('coKodePromo');
    if (kodeInput) {
      kodeInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyKodePromo();
        }
      });
      kodeInput.addEventListener('blur', function () {
        if (String(kodeInput.value || '').trim().toUpperCase() !== String(co.kodePromo || '')) {
          kodeInput.value = co.kodePromo || '';
        }
      });
    }

    // Input jarak KM manual & preset
    const jarakInput = $('coJarakInput');
    if (jarakInput) {
      const updateDist = function () {
        const val = parseFloat(jarakInput.value);
        if (!isNaN(val) && val >= 0) {
          co.jarakInput = val;
          C.render();
        }
      };
      jarakInput.addEventListener('input', updateDist);
      jarakInput.addEventListener('change', updateDist);
    }

    const calcBtn = $('coJarakCalcBtn');
    if (calcBtn) {
      calcBtn.addEventListener('click', function () {
        const val = parseFloat(jarakInput ? jarakInput.value : '');
        if (isNaN(val) || val < 0) {
          U.toast('Silakan masukkan angka jarak dalam KM.', 'warning');
          return;
        }
        co.jarakInput = val;
        C.render();
        const quote = computeQuote();
        const msg = quote.ship.gratis
          ? 'Jarak ' + val + ' KM: Gratis ongkir (≤ 2 KM)!'
          : 'Jarak ' + val + ' KM: Ongkir ' + U.rupiah(quote.ship.ongkir) + '.';
        U.toast(msg, 'info');
      });
    }

    document.querySelectorAll('.preset-dist-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const dist = parseFloat(btn.getAttribute('data-dist'));
        co.jarakInput = dist;
        if (jarakInput) jarakInput.value = dist;
        C.render();
        const quote = computeQuote();
        U.toast('Jarak diatur ke ' + dist + ' KM. Ongkir: ' + (quote.ship.gratis ? 'Gratis (Rp 0)' : U.rupiah(quote.ship.ongkir)), 'info');
      });
    });

    // Pilihan Metode Bayar
    document.querySelectorAll('.pay-method-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const val = btn.getAttribute('data-pay-val');
        co.form.metode_bayar = val;
        if ($('coMetodeBayar')) $('coMetodeBayar').value = val;
        renderPaymentPanel();
      });
    });

    // Pilihan Bank Transfer
    document.querySelectorAll('.bank-pill-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const bank = btn.getAttribute('data-bank');
        co.bankPilihan = bank;
        renderPaymentPanel();
      });
    });

    // Pilihan E-Wallet
    document.querySelectorAll('.wallet-pill-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const wallet = btn.getAttribute('data-wallet');
        co.ewalletPilihan = wallet;
        renderPaymentPanel();
      });
    });

    // Salin Rekening & Salin E-Wallet
    const copyRek = $('coCopyRekBtn');
    if (copyRek) {
      copyRek.addEventListener('click', function () {
        const nomor = $('coBankNomor') ? $('coBankNomor').textContent.trim() : '8410928371';
        U.copyText(nomor, 'Nomor rekening ' + (co.bankPilihan || 'BCA') + ' (' + nomor + ') berhasil disalin!');
      });
    }
    const copyWallet = $('coCopyWalletBtn');
    if (copyWallet) {
      copyWallet.addEventListener('click', function () {
        const nomor = $('coWalletNomor') ? $('coWalletNomor').textContent.trim() : '0812-3456-7890';
        U.copyText(nomor, 'Nomor HP merchant ' + nomor + ' berhasil disalin!');
      });
    }

    const submit = $('coSubmitBtn');
    if (submit) submit.addEventListener('click', function () { handleSubmit(false); });
    const wa = $('coWaBtn');
    if (wa) wa.addEventListener('click', function () { handleSubmit(true); });

    const stockRefresh = setInterval(function () {
      if (state.page !== 'checkout' || document.hidden) return;
      const quote = computeQuote();
      renderStockWarning();
      renderSummary(quote);
      renderMessages(quote);
    }, 4000);
    if (stockRefresh && stockRefresh.unref) stockRefresh.unref();
  };

  /* ------------------------------ Sukses ---------------------------------- */
  function pseudoQr(canvas, payload) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const size = 208;
    const modules = 29;
    const cell = size / modules;
    canvas.width = size;
    canvas.height = size;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    let seed = 2166136261;
    const text = String(payload || '');
    for (let i = 0; i < text.length; i++) {
      seed ^= text.charCodeAt(i);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    const rand = function () {
      seed ^= seed << 13; seed >>>= 0;
      seed ^= seed >>> 17;
      seed ^= seed << 5; seed >>>= 0;
      return seed / 4294967296;
    };
    ctx.fillStyle = '#0f172a';
    for (let y = 0; y < modules; y++) {
      for (let x = 0; x < modules; x++) {
        if (rand() > 0.52) ctx.fillRect(Math.round(x * cell), Math.round(y * cell), Math.ceil(cell), Math.ceil(cell));
      }
    }
    function finder(ox, oy) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox * cell, oy * cell, cell * 7, cell * 7);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(ox * cell, oy * cell, cell * 7, cell * 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect((ox + 1) * cell, (oy + 1) * cell, cell * 5, cell * 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect((ox + 2) * cell, (oy + 2) * cell, cell * 3, cell * 3);
    }
    finder(0, 0);
    finder(modules - 7, 0);
    finder(0, modules - 7);
  }

  function renderSuccess(order) {
    const box = $('successContent');
    if (!box || !order) return;
    const mb = String(order.metode_asal || order.metode_bayar || 'qris').toLowerCase();
    const isQris = mb === 'qris';
    const isTransfer = mb.indexOf('transfer') === 0 || mb === 'bank';
    const isEwallet = mb.indexOf('ewallet') === 0 || mb === 'wallet';
    const isCod = mb === 'cod';

    const items = (order.items || []).map(function (it) {
      return '<div class="flex items-start justify-between gap-2 text-sm"><span class="min-w-0 text-slate-700">' +
        U.escape(it.nama_produk) + ' <span class="text-slate-400">×' + it.jumlah + '</span></span>' +
        '<span class="flex-shrink-0 font-bold text-slate-900">' + U.rupiah(it.subtotal || (it.harga_satuan * it.jumlah)) + '</span></div>';
    }).join('');

    const ongkirLabel = order.jarak_km
      ? 'Ongkos Kirim (Jarak ' + order.jarak_km + ' KM)'
      : 'Ongkos Kirim';

    const summary =
      '<div class="sum-row"><span class="text-slate-500">Subtotal</span><span>' + U.rupiah(order.subtotal) + '</span></div>' +
      (order.diskon_promo ? '<div class="sum-row"><span class="text-slate-500">Diskon promo</span><span class="text-emerald-700">-' + U.rupiah(order.diskon_promo) + '</span></div>' : '') +
      (order.voucher_diskon ? '<div class="sum-row"><span class="text-slate-500">Voucher</span><span class="text-emerald-700">-' + U.rupiah(order.voucher_diskon) + '</span></div>' : '') +
      (order.diskon_kode ? '<div class="sum-row"><span class="text-slate-500">Kode promo</span><span class="text-emerald-700">-' + U.rupiah(order.diskon_kode) + '</span></div>' : '') +
      '<div class="sum-row"><span class="text-slate-500">' + U.escape(ongkirLabel) + '</span><span>' + (order.ongkir_gratis || order.ongkir === 0 ? 'Gratis (Rp 0)' : U.rupiah(order.ongkir)) + '</span></div>' +
      '<div class="sum-row total"><span>Total bayar</span><span class="text-brand-900 font-extrabold">' + U.rupiah(order.total_bayar) + '</span></div>';

    // Dynamic QRIS EMV Payload
    const qrData = order.qr_payload || (typeof U.buildDynamicQRIS === 'function'
      ? U.buildDynamicQRIS({ amount: order.total_bayar, nota_id: order.nota_id })
      : ('QRIS|' + order.nota_id + '|' + order.total_bayar));

    // Bank account lookup
    const bankCode = order.bank_pilihan || 'BCA';
    const bank = (U.BANK_ACCOUNTS || []).find(function (b) { return b.code === bankCode; }) || { code: 'BCA', name: 'Bank BCA', nomor: '8410928371', atas_nama: 'Warung Bhakti Karya / Budi Santoso' };

    // E-wallet lookup
    const walletCode = order.ewallet_pilihan || 'GOPAY';
    const wallet = (U.EWALLETS || []).find(function (w) { return w.code === walletCode; }) || { code: 'GOPAY', name: 'GoPay', nomor: '0812-3456-7890', atas_nama: 'Warung Bhakti Karya' };

    let paymentHtml = '';
    if (isQris) {
      paymentHtml =
        '<div class="mt-3 rounded-2xl border border-brand-200 bg-brand-50/60 p-4 text-center">' +
          '<div class="flex items-center justify-center gap-2 text-sm font-extrabold text-brand-900">' +
            W.icon('qr-code', 'w-5 h-5 text-brand-700') + ' Barcode QRIS Instant (EMV Dynamic)' +
          '</div>' +
          '<div class="mt-3 flex justify-center">' +
            '<div class="rounded-2xl bg-white p-3 shadow-md border border-slate-200 text-center">' +
              '<img id="successQrImg" src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(qrData) + '" alt="QRIS Barcode" class="block h-52 w-52 mx-auto rounded-lg" onerror="this.classList.add(\'hidden\');var c=document.getElementById(\'successQr\');if(c)c.classList.remove(\'hidden\');">' +
              '<canvas id="successQr" class="hidden h-52 w-52 mx-auto" aria-label="QR pembayaran dinamis"></canvas>' +
            '</div>' +
          '</div>' +
          '<p class="mt-2 text-sm font-extrabold text-brand-950">Nominal Otomatis: ' + U.rupiah(order.total_bayar) + '</p>' +
          '<p class="text-xs font-semibold text-slate-500 mt-0.5">Warung Bhakti Karya • Cilangkap, Depok</p>' +
          '<p class="text-[11px] text-slate-500 mt-1">Scan via BCA Mobile, Livin, BRImo, GoPay, OVO, DANA, ShopeePay, dll.</p>' +
          '<button type="button" id="successCopyQrBtn" class="btn btn-ghost btn-sm mt-2 text-xs font-bold text-brand-800">' +
            W.icon('copy', 'w-3.5 h-3.5') + ' Salin String QRIS EMV' +
          '</button>' +
        '</div>';
    } else if (isTransfer) {
      paymentHtml =
        '<div class="mt-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">' +
          '<div class="flex items-center justify-between">' +
            '<div class="flex items-center gap-2 text-sm font-extrabold text-blue-950">' +
              W.icon('credit-card', 'w-5 h-5 text-blue-700') + ' Transfer Bank ' + U.escape(bank.name) +
            '</div>' +
            '<span class="badge badge-brand font-extrabold">' + U.escape(bank.code) + '</span>' +
          '</div>' +
          '<div class="mt-3 rounded-xl bg-white border border-blue-100 p-3.5 space-y-2">' +
            '<div>' +
              '<p class="text-xs text-slate-500">Nomor Rekening Tujuan:</p>' +
              '<p class="font-mono text-xl font-extrabold text-slate-900 tracking-wider">' + U.escape(bank.nomor) + '</p>' +
              '<p class="text-xs text-slate-600 mt-0.5">a.n. <strong class="text-slate-800">' + U.escape(bank.atas_nama) + '</strong></p>' +
            '</div>' +
            '<button type="button" id="successCopyRekBtn" class="btn btn-outline btn-sm w-full font-bold text-xs text-brand-700">' +
              W.icon('copy', 'w-3.5 h-3.5') + ' Salin Nomor Rekening' +
            '</button>' +
          '</div>' +
          '<div class="mt-2.5 rounded-lg bg-blue-100/60 p-2 text-xs text-blue-950 font-semibold">' +
            'Nominal Transfer Tepat: <strong>' + U.rupiah(order.total_bayar) + '</strong>' +
          '</div>' +
          '<p class="mt-2 text-xs text-slate-500">Simpan bukti transfer m-banking/ATM dan konfirmasikan ke WhatsApp toko.</p>' +
        '</div>';
    } else if (isEwallet) {
      paymentHtml =
        '<div class="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">' +
          '<div class="flex items-center justify-between">' +
            '<div class="flex items-center gap-2 text-sm font-extrabold text-emerald-950">' +
              W.icon('smartphone', 'w-5 h-5 text-emerald-700') + ' Pembayaran E-Wallet ' + U.escape(wallet.name) +
            '</div>' +
            '<span class="badge badge-emerald font-extrabold">' + U.escape(wallet.code) + '</span>' +
          '</div>' +
          '<div class="mt-3 rounded-xl bg-white border border-emerald-100 p-3.5 space-y-2">' +
            '<div>' +
              '<p class="text-xs text-slate-500">Nomor HP Merchant:</p>' +
              '<p class="font-mono text-xl font-extrabold text-slate-900 tracking-wider">' + U.escape(wallet.nomor) + '</p>' +
              '<p class="text-xs text-slate-600 mt-0.5">a.n. <strong class="text-slate-800">' + U.escape(wallet.atas_nama) + '</strong></p>' +
            '</div>' +
            '<button type="button" id="successCopyWalletBtn" class="btn btn-outline btn-sm w-full font-bold text-xs text-brand-700">' +
              W.icon('copy', 'w-3.5 h-3.5') + ' Salin Nomor HP' +
            '</button>' +
          '</div>' +
          '<div class="mt-2.5 rounded-lg bg-emerald-100/60 p-2 text-xs text-emerald-950 font-semibold">' +
            'Nominal Saldo: <strong>' + U.rupiah(order.total_bayar) + '</strong>' +
          '</div>' +
          '<p class="mt-2 text-xs text-slate-500">Kirim saldo sejumlah total di atas lalu kirim bukti transfer ke WhatsApp toko.</p>' +
        '</div>';
    } else {
      paymentHtml =
        '<div class="mt-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-center">' +
          '<div class="flex items-center justify-center gap-2 text-sm font-extrabold text-amber-950">' +
            W.icon('banknote', 'w-5 h-5 text-amber-700') + ' Bayar di Tempat (COD)' +
          '</div>' +
          '<p class="mt-1.5 text-sm font-extrabold text-slate-900">Total Siap Bayar: ' + U.rupiah(order.total_bayar) + '</p>' +
          '<p class="mt-1 text-xs text-slate-600">Siapkan uang tunai pas saat kurir tiba atau saat mengambil barang di toko.</p>' +
        '</div>';
    }

    box.innerHTML =
      '<div class="brand-gradient px-5 pb-5 pt-6 text-white text-center">' +
        '<img src="img/Logo Bhaktikarya.jpeg" alt="Logo Bhakti Karya" class="h-16 w-16 rounded-2xl object-contain bg-white p-1 mx-auto shadow-lg mb-2.5">' +
        '<h2 class="text-2xl font-extrabold">Pesanan Berhasil Dibuat</h2>' +
        '<p class="mt-1 text-sm text-white/90">Warung Grosir Bhakti Karya Cilangkap</p>' +
        '<p class="mt-3 rounded-xl bg-white/15 px-3 py-2 font-mono text-xl font-extrabold tracking-wide">' + U.escape(order.nota_id) + '</p>' +
      '</div>' +
      '<div class="p-4 sm:p-5">' +
        (order.toko_tutup
          ? '<div class="mb-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">Toko sedang tutup. ' + U.escape(order.toko_pesan || 'Pesanan diproses saat toko buka.') + '</div>'
          : '') +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<span class="badge badge-emerald">' + U.escape(U.statusMeta(order.status).label) + '</span>' +
          '<span class="text-sm font-semibold text-slate-600">' + U.escape(U.deliveryLabel(order.metode_kirim)) + ' · ' + U.escape(U.paymentLabel(order.metode_asal || order.metode_bayar)) + '</span>' +
        '</div>' +
        '<div class="mt-3 space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">' + items + '</div>' +
        '<div class="mt-3 rounded-2xl border border-slate-200 p-3">' + summary + '</div>' +
        paymentHtml +
        '<div class="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">' +
          'Poin masuk setelah pesanan berstatus “Tiba di Lokasi”. Estimasi ' + U.number(order.poin_didapat || order.estimasi_poin || 0) + ' poin.' +
        '</div>' +
        '<div class="mt-4 grid gap-2">' +
          '<button type="button" class="btn btn-primary btn-lg w-full" data-success-track="' + U.escape(order.nota_id) + '">' +
            W.icon('search', 'w-5 h-5') + ' Lacak pesanan</button>' +
          '<a class="btn btn-wa w-full" target="_blank" rel="noopener" href="' + U.escape(waLinkFor(order)) + '">' +
            W.icon('whatsapp', 'w-5 h-5') + ' Konfirmasi via WhatsApp</a>' +
          '<button type="button" class="btn btn-outline w-full" data-close-modal="successModal">Tutup</button>' +
        '</div>' +
      '</div>';

    W.hydrateIcons(box);
    const qrCanvas = $('successQr');
    if (qrCanvas) pseudoQr(qrCanvas, qrData);

    const copyQrBtn = $('successCopyQrBtn');
    if (copyQrBtn) copyQrBtn.addEventListener('click', function () { U.copyText(qrData, 'String QRIS EMV disalin!'); });
    const copyRekBtn = $('successCopyRekBtn');
    if (copyRekBtn) copyRekBtn.addEventListener('click', function () { U.copyText(bank.nomor, 'Nomor rekening ' + bank.name + ' disalin!'); });
    const copyWallBtn = $('successCopyWalletBtn');
    if (copyWallBtn) copyWallBtn.addEventListener('click', function () { U.copyText(wallet.nomor, 'Nomor HP e-wallet disalin!'); });

    const track = box.querySelector('[data-success-track]');
    if (track) {
      track.addEventListener('click', function () {
        U.closeModal('successModal');
        App.go('pesanan', { noScroll: true });
        const input = $('trackNota');
        if (input) input.value = order.nota_id;
        App.trackOrder(order.nota_id);
      });
    }
  }

  App.bindCheckoutEvents = C.bindCheckoutEvents;
  App.checkout = C;
})(window.WGK = window.WGK || {});
