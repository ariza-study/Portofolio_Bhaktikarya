/* ==========================================================================
   Utility & UI helpers
   ========================================================================== */
(function (W) {
  'use strict';

  const CFG = W.CONFIG;
  const placeholder = 'img/placeholder.svg';

  const U = {};

  U.rupiah = function (value, withPrefix) {
    const n = Number(value || 0);
    const text = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n);
    return withPrefix === false ? text : 'Rp ' + text;
  };

  U.number = function (value) {
    return new Intl.NumberFormat('id-ID').format(Number(value || 0));
  };

  U.parseNumber = function (value) {
    if (typeof value === 'number') return value;
    const clean = String(value || '').replace(/[^\d,-]/g, '').replace(',', '.');
    return Number(clean) || 0;
  };

  U.escape = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  U.safeImage = function (url) {
    const u = String(url || '').trim();
    if (!u || u === '-') return placeholder;
    if (/^(https?:\/\/|data:image\/|img\/|assets\/)/i.test(u)) return u;
    return placeholder;
  };

  U.fallbackImage = "this.onerror=null;this.src='" + placeholder + "';";

  U.normalizePhone = function (phone) {
    let p = String(phone || '').replace(/[^\d+]/g, '');
    if (p.indexOf('+62') === 0) p = '0' + p.slice(3);
    if (p.indexOf('62') === 0) p = '0' + p.slice(2);
    return p;
  };

  U.formatPhone = function (phone) {
    const p = U.normalizePhone(phone);
    if (!p) return '-';
    return p.replace(/(\d{4})(\d{3,4})(\d{3,4})/, '$1-$2-$3');
  };

  U.toDate = function (value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  };

  U.formatDate = function (value, opts) {
    const d = U.toDate(value);
    if (!d) return '-';
    const o = Object.assign({ day: 'numeric', month: 'short', year: 'numeric' }, opts || {});
    return new Intl.DateTimeFormat('id-ID', o).format(d);
  };

  U.formatDateTime = function (value) {
    const d = U.toDate(value);
    if (!d) return '-';
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(d).replace('.', ':');
  };

  U.formatTime = function (value) {
    const d = U.toDate(value);
    if (!d) return '-';
    return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(d).replace('.', ':');
  };

  U.timeAgo = function (value) {
    const d = U.toDate(value);
    if (!d) return '-';
    const diff = Date.now() - d.getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'baru saja';
    if (minutes < 60) return minutes + ' menit lalu';
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' jam lalu';
    const days = Math.floor(hours / 24);
    if (days < 7) return days + ' hari lalu';
    return U.formatDate(d);
  };

  U.localDateKey = function (d) {
    const date = d ? U.toDate(d) : new Date();
    if (!date) return '';
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  };

  U.addDays = function (date, amount) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + amount);
    return d;
  };

  U.todayLong = function () {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date());
  };

  U.greeting = function () {
    const h = new Date().getHours();
    if (h < 11) return 'Selamat pagi';
    if (h < 15) return 'Selamat siang';
    if (h < 19) return 'Selamat sore';
    return 'Selamat malam';
  };

  U.debounce = function (fn, wait) {
    let t = null;
    return function () {
      const args = arguments;
      const ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait || 250);
    };
  };

  U.storage = {
    get: function (key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      try { localStorage.removeItem(key); } catch (e) {}
    }
  };

  U.uid = function (prefix) {
    return (prefix || 'ID') + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  };

  U.STATUSES = ['Diterima', 'Dikemas', 'Dalam Kurir', 'Tiba di Lokasi'];

  U.statusMeta = function (status) {
    const map = {
      'Diterima': {
        label: 'Diterima', title: 'Pesanan Diterima', desc: 'Pesanan sudah masuk dan sedang menunggu diproses.', icon: 'receipt',
        badge: 'badge badge-amber', dot: 'bg-amber-500', step: 'bg-amber-500'
      },
      'Dikemas': {
        label: 'Dikemas', title: 'Sedang Dikemas', desc: 'Belanjaan sedang disiapkan dan dikemas oleh tim toko.', icon: 'package',
        badge: 'badge badge-sky', dot: 'bg-sky-500', step: 'bg-sky-500'
      },
      'Dalam Kurir': {
        label: 'Dalam Kurir', title: 'Dalam Perjalanan', desc: 'Pesanan sedang dibawa kurir menuju alamat tujuan.', icon: 'truck',
        badge: 'badge badge-violet', dot: 'bg-violet-500', step: 'bg-violet-500'
      },
      'Tiba di Lokasi': {
        label: 'Tiba di Lokasi', title: 'Tiba di Lokasi', desc: 'Pesanan sudah sampai di alamat tujuan.', icon: 'check-circle',
        badge: 'badge badge-emerald', dot: 'bg-emerald-500', step: 'bg-emerald-500'
      },
      'Dibatalkan': {
        label: 'Dibatalkan', title: 'Pesanan Dibatalkan', desc: 'Pesanan dibatalkan. Stok dan poin sudah dikembalikan.', icon: 'x-circle',
        badge: 'badge badge-rose', dot: 'bg-rose-500', step: 'bg-rose-500'
      },
      'Dikembalikan': {
        label: 'Dikembalikan', title: 'Pesanan Dikembalikan', desc: 'Pesanan dikembalikan. Stok dan poin sudah disesuaikan.', icon: 'rotate',
        badge: 'badge badge-rose', dot: 'bg-rose-500', step: 'bg-rose-500'
      }
    };
    return map[status] || map['Diterima'];
  };

  U.paymentLabel = function (code) {
    const c = String(code || '').toLowerCase();
    if (c === 'cod') return 'COD / Bayar di Tempat';
    if (c === 'transfer' || c.indexOf('transfer_') === 0 || c === 'bank') {
      if (c.indexOf('bca') !== -1) return 'Transfer Bank BCA';
      if (c.indexOf('mandiri') !== -1) return 'Transfer Bank Mandiri';
      if (c.indexOf('bri') !== -1) return 'Transfer Bank BRI';
      return 'Transfer Bank (BCA/Mandiri/BRI)';
    }
    if (c === 'ewallet' || c.indexOf('ewallet_') === 0 || c === 'wallet') {
      if (c.indexOf('gopay') !== -1) return 'E-Wallet GoPay';
      if (c.indexOf('ovo') !== -1) return 'E-Wallet OVO';
      if (c.indexOf('dana') !== -1) return 'E-Wallet DANA';
      if (c.indexOf('shopeepay') !== -1) return 'E-Wallet ShopeePay';
      return 'E-Wallet (GoPay/OVO/Dana/ShopeePay)';
    }
    if (c === 'qris') return 'QRIS Instant';
    return code || 'QRIS Instant';
  };

  /* ---------------------- Data Rekening & E-Wallet ------------------------- */
  U.BANK_ACCOUNTS = [
    { code: 'BCA', name: 'BCA', nomor: '8410928371', atas_nama: 'Warung Bhakti Karya / Budi Santoso' },
    { code: 'MANDIRI', name: 'Mandiri', nomor: '1570008927163', atas_nama: 'Warung Bhakti Karya / Budi Santoso' },
    { code: 'BRI', name: 'BRI', nomor: '034101002938531', atas_nama: 'Warung Bhakti Karya / Budi Santoso' }
  ];

  U.EWALLETS = [
    { code: 'GOPAY', name: 'GoPay', nomor: '0812-3456-7890', atas_nama: 'Bhakti Karya' },
    { code: 'OVO', name: 'OVO', nomor: '0812-3456-7890', atas_nama: 'Bhakti Karya' },
    { code: 'DANA', name: 'DANA', nomor: '0812-3456-7890', atas_nama: 'Bhakti Karya' },
    { code: 'SHOPEEPAY', name: 'ShopeePay', nomor: '0812-3456-7890', atas_nama: 'Bhakti Karya' }
  ];

  /* ------------------- Standar QRIS EMV TLV + CRC16 ------------------------ */
  U.crc16 = function (str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= (str.charCodeAt(i) << 8);
      for (let j = 0; j < 8; j++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
        } else {
          crc = (crc << 1) & 0xFFFF;
        }
      }
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
  };

  U.buildDynamicQRIS = function (opts) {
    const o = opts || {};
    const amount = Math.max(0, Math.round(Number(o.amount || o.total_bayar || 0)));
    const merchantName = String(o.merchantName || (CFG.STORE && CFG.STORE.nama) || 'WARUNG BHAKTI KARYA').toUpperCase().slice(0, 25);
    const city = String(o.city || (CFG.STORE && CFG.STORE.kota) || 'DEPOK').toUpperCase().slice(0, 15);
    const postal = String(o.postal || '16457').slice(0, 10);
    const invoice = String(o.nota_id || o.invoiceNo || 'WGK-ORDER').slice(0, 25);

    function tlv(tag, val) {
      const s = String(val == null ? '' : val);
      const len = s.length < 10 ? '0' + s.length : String(s.length);
      return tag + len + s;
    }

    let payload = '';
    payload += tlv('00', '01'); // Payload Format Indicator
    payload += tlv('01', '12'); // Point of Initiation Method: 12 (Dynamic with specific amount)
    // Tag 26: Merchant Account Information
    const tag26 = tlv('00', 'ID.CO.QRIS.WWW') + tlv('01', 'ID1020000000000') + tlv('02', '01');
    payload += tlv('26', tag26);
    payload += tlv('52', '5411'); // Merchant Category Code (Grocery Stores / Supermarkets)
    payload += tlv('53', '360');  // Transaction Currency IDR (360)
    if (amount > 0) {
      payload += tlv('54', String(amount)); // Transaction Amount
    }
    payload += tlv('58', 'ID');   // Country Code
    payload += tlv('59', merchantName); // Merchant Name
    payload += tlv('60', city);   // Merchant City
    payload += tlv('61', postal); // Postal Code
    if (invoice) {
      const tag62 = tlv('01', invoice); // Additional Data (Bill Number / Invoice)
      payload += tlv('62', tag62);
    }
    // Tag 63: CRC16
    const toCheck = payload + '6304';
    const crc = U.crc16(toCheck);
    return toCheck + crc;
  };

  U.copyText = function (text, message) {
    const str = String(text || '');
    if (!str) return;
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(function () {
        U.toast(message || 'Berhasil disalin!', 'success');
      }).catch(function () {
        U.fallbackCopyText(str, message);
      });
    } else {
      U.fallbackCopyText(str, message);
    }
  };

  U.fallbackCopyText = function (text, message) {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      U.toast(message || 'Berhasil disalin!', 'success');
    } catch (e) {
      U.toast('Silakan salin teks secara manual.', 'info');
    }
  };

  U.deliveryLabel = function (code) {
    var c = String(code || '').toLowerCase();
    if (c === 'ambil') return 'Ambil di Toko';
    return 'Diantar';
  };

  U.buildTimeline = function (order) {
    var cancelled = U.statusMeta(order.status).label === 'Dibatalkan' ||
      U.statusMeta(order.status).label === 'Dikembalikan';
    var currentIndex = U.STATUSES.indexOf(order.status);
    var keyMap = {
      'Diterima': 'diterima_at',
      'Dikemas': 'dikemas_at',
      'Dalam Kurir': 'dikirim_at',
      'Tiba di Lokasi': 'tiba_at'
    };
    var descriptions = {
      'Diterima': 'Pesanan tercatat di sistem toko.',
      'Dikemas': 'Pesanan sedang disiapkan oleh tim gudang.',
      'Dalam Kurir': 'Pesanan diantar menuju lokasi Anda.',
      'Tiba di Lokasi': 'Pesanan diterima di alamat tujuan.'
    };
    return U.STATUSES.map(function (status, index) {
      return {
        status: status,
        label: status === 'Dalam Kurir' ? 'Dalam Kurir' : status,
        description: descriptions[status],
        at: order[keyMap[status]] || null,
        done: cancelled ? !!order[keyMap[status]] : currentIndex >= index,
        current: !cancelled && currentIndex === index
      };
    });
  };

  /* ------------------------- Huruf & tampilan ---------------------------- */
  U.getFontScale = function () {
    var n = Number(U.storage.get(CFG.FONT_KEY, 100));
    return CFG.FONT_SIZES.indexOf(n) === -1 ? 100 : n;
  };

  U.applyFontScale = function (size) {
    var n = Number(size);
    if (CFG.FONT_SIZES.indexOf(n) === -1) n = 100;
    U.storage.set(CFG.FONT_KEY, n);
    document.documentElement.setAttribute('data-font-size', String(n));
    return n;
  };

  U.nextFontScale = function () {
    var sizes = CFG.FONT_SIZES;
    var idx = sizes.indexOf(U.getFontScale());
    return sizes[(idx + 1) % sizes.length];
  };

  U.fontScaleLabel = function (size) {
    var n = Number(size || U.getFontScale());
    return n === 100 ? 'Biasa' : n + '%';
  };

  /* ----------------------------- Stok ------------------------------------ */
  U.stockMeta = function (stok, lowStock) {
    var low = lowStock || (CFG.SETTINGS && CFG.SETTINGS.low_stock) || 10;
    if (W.Rules) return W.Rules.stockStatus(stok, low);
    var s = Number(stok || 0);
    if (s <= 0) return { label: 'Habis', key: 'habis', className: 'stock-out', text: 'Barang Habis' };
    if (s <= low) return { label: 'Menipis', key: 'menipis', className: 'stock-low', text: 'Sisa ' + s };
    return { label: 'Aman', key: 'aman', className: 'stock-ok', text: 'Sisa ' + s };
  };

  U.stockHint = function (stok) {
    var s = Number(stok || 0);
    if (s <= 0) return 'Barang habis';
    if (s <= 5) return 'Tinggal ' + s + ', buruan!';
    return 'Sisa ' + s;
  };

  U.countdown = function (end) {
    if (W.Rules) return W.Rules.daysLeftLabel(end);
    return '';
  };

  U.cartCount = function (cart) {
    return (cart || []).reduce(function (sum, item) { return sum + Number(item.jumlah || 0); }, 0);
  };

  U.setLoading = function (button, loading, labelWhenLoading) {
    if (!button) return;
    if (loading) {
      button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span><span>' + (labelWhenLoading || 'Memproses...') + '</span>';
      button.classList.add('opacity-80', 'cursor-wait');
    } else {
      if (button.dataset.originalHtml) button.innerHTML = button.dataset.originalHtml;
      button.disabled = false;
      button.classList.remove('opacity-80', 'cursor-wait');
    }
  };

  U.copy = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        U.toast('Teks berhasil disalin.', 'success');
      }).catch(function () {
        U.toast('Gagal menyalin teks.', 'error');
      });
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); U.toast('Teks berhasil disalin.', 'success'); }
      catch (e) { U.toast('Gagal menyalin teks.', 'error'); }
      ta.remove();
    }
  };

  /* ----------------------------- Modal helpers ---------------------------- */
  U._modalStack = U._modalStack || [];

  function modalFocusables(el) {
    return Array.prototype.slice.call(el.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function (node) { return node.offsetParent !== null; });
  }

  U.openModal = function (id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    const alreadyOpen = !el.classList.contains('hidden');
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('overflow-hidden');
    if (!alreadyOpen) U._modalStack.push({ el: el, trigger: document.activeElement });
    setTimeout(function () {
      const input = el.querySelector('[data-autofocus]');
      if (input) { try { input.focus(); } catch (e) {} return; }
      const items = modalFocusables(el);
      if (items.length) { try { items[0].focus(); } catch (e) {} }
    }, 80);
    el.dispatchEvent(new CustomEvent('modal:open'));
  };

  U.closeModal = function (id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
    const open = document.querySelectorAll('[data-modal]:not(.hidden)').length;
    if (!open) document.body.classList.remove('overflow-hidden');
    let entry = null;
    for (let i = U._modalStack.length - 1; i >= 0; i--) {
      if (U._modalStack[i].el === el) { entry = U._modalStack.splice(i, 1)[0]; break; }
    }
    if (entry && entry.trigger && typeof entry.trigger.focus === 'function' && document.contains(entry.trigger)) {
      try { entry.trigger.focus(); } catch (e) {}
    }
    el.dispatchEvent(new CustomEvent('modal:close'));
  };

  U.closeTopModal = function () {
    const open = Array.from(document.querySelectorAll('[data-modal]:not(.hidden)'));
    if (open.length) U.closeModal(open[open.length - 1]);
  };

  U.toast = function (message, type, title) {
    let wrap = document.getElementById('toastContainer');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'toastContainer';
      wrap.className = 'toast-container';
      wrap.setAttribute('aria-live', 'polite');
      document.body.appendChild(wrap);
    }
    const t = type || 'success';
    const iconName = t === 'error' ? 'alert-triangle' : t === 'info' ? 'info' : t === 'warning' ? 'alert-triangle' : 'check-circle';
    const titleMap = { success: 'Berhasil', error: 'Ups!', info: 'Informasi', warning: 'Perhatian' };
    const el = document.createElement('div');
    el.className = 'toast toast-' + t;
    el.innerHTML =
      '<div class="toast-icon">' + W.icon(iconName, 'w-5 h-5') + '</div>' +
      '<div class="min-w-0 flex-1"><p class="text-sm font-bold text-slate-800">' + U.escape(title || titleMap[t]) + '</p>' +
      '<p class="text-xs text-slate-600 mt-0.5 leading-relaxed">' + U.escape(message) + '</p></div>' +
      '<button type="button" class="toast-close" aria-label="Tutup">' + W.icon('x', 'w-4 h-4') + '</button>';
    wrap.appendChild(el);
    const remove = function () {
      el.classList.add('toast-out');
      setTimeout(function () { el.remove(); }, 250);
    };
    el.querySelector('.toast-close').addEventListener('click', remove);
    setTimeout(remove, t === 'error' ? 6000 : 4000);
  };

  U.confirm = function (options) {
    const opt = Object.assign({
      title: 'Konfirmasi',
      message: 'Apakah Anda yakin?',
      confirmText: 'Ya, lanjutkan',
      cancelText: 'Batal',
      danger: false,
      icon: 'alert-triangle'
    }, options || {});

    return new Promise(function (resolve) {
      const overlay = document.createElement('div');
      overlay.className = 'confirm-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.innerHTML =
        '<div class="confirm-card">' +
          '<div class="confirm-icon ' + (opt.danger ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600') + '">' +
            W.icon(opt.icon, 'w-6 h-6') +
          '</div>' +
          '<h3 class="text-lg font-extrabold text-slate-900">' + U.escape(opt.title) + '</h3>' +
          '<p class="text-sm text-slate-500 mt-2 leading-relaxed">' + U.escape(opt.message) + '</p>' +
          '<div class="flex gap-3 mt-6">' +
            '<button type="button" class="btn btn-ghost flex-1" data-confirm-cancel>' + U.escape(opt.cancelText) + '</button>' +
            '<button type="button" class="btn ' + (opt.danger ? 'btn-danger' : 'btn-primary') + ' flex-1" data-confirm-ok>' + U.escape(opt.confirmText) + '</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      document.body.classList.add('overflow-hidden');

      const cleanup = function (result) {
        overlay.classList.add('confirm-out');
        setTimeout(function () {
          overlay.remove();
          if (!document.querySelector('[data-modal]:not(.hidden)') && !document.querySelector('.confirm-overlay')) {
            document.body.classList.remove('overflow-hidden');
          }
        }, 160);
        resolve(result);
      };
      overlay.querySelector('[data-confirm-ok]').addEventListener('click', function () { cleanup(true); });
      overlay.querySelector('[data-confirm-cancel]').addEventListener('click', function () { cleanup(false); });
      overlay.addEventListener('click', function (e) { if (e.target === overlay) cleanup(false); });
      setTimeout(function () { overlay.querySelector('[data-confirm-ok]').focus(); }, 60);
    });
  };

  U.rupiahShort = function (value) {
    var n = Number(value || 0);
    if (n >= 1000000) return 'Rp ' + (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1).replace('.', ',') + ' jt';
    if (n >= 1000) return 'Rp ' + Math.round(n / 1000) + 'rb';
    return U.rupiah(n);
  };

  U.phoneOk = function (phone) {
    var p = U.normalizePhone(phone).replace(/\D/g, '');
    return p.length >= 9 && p.length <= 15;
  };

  U.gmapsLink = function (lat, lng) {
    if (lat === undefined || lng === undefined || lat === null || lng === null) return '';
    return 'https://maps.google.com/?q=' + encodeURIComponent(lat + ',' + lng);
  };

  U.scrollTop = function (behavior) {
    try { window.scrollTo({ top: 0, behavior: behavior || 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  };

  U.sum = function (list, pick) {
    return (list || []).reduce(function (total, item) {
      return total + Number((pick ? pick(item) : item) || 0);
    }, 0);
  };

  /**
   * Toast error yang ramah, selalu menyediakan tombol "Coba Lagi" bila
   * pemanggil memberi fungsi percobaan ulang.
   */
  U.errorToast = function (message, onRetry, title) {
    U.toast(message || 'Terjadi gangguan. Silakan coba lagi.', 'error', title || 'Belum berhasil');
    if (typeof onRetry !== 'function') return;
    var wrap = document.getElementById('toastContainer');
    if (!wrap) return;
    var last = wrap.lastElementChild;
    if (!last) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white min-h-[40px]';
    btn.textContent = 'Coba Lagi';
    btn.addEventListener('click', function () {
      last.remove();
      onRetry();
    });
    var body = last.querySelector('.min-w-0');
    if (body) body.appendChild(btn);
  };

  U.session = {
    get: function (key, fallback) {
      try {
        var raw = sessionStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      try { sessionStorage.removeItem(key); } catch (e) {}
    }
  };

  U.initFontScale = function () {
    U.applyFontScale(U.getFontScale());
  };

  U.initUI = function () {
    if (U._uiReady) return;
    U._uiReady = true;
    document.addEventListener('click', function (e) {
      const closer = e.target.closest('[data-close-modal]');
      if (closer) {
        const id = closer.getAttribute('data-close-modal');
        const target = id ? document.getElementById(id) : closer.closest('[data-modal]');
        if (target) U.closeModal(target);
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        const confirm = document.querySelector('.confirm-overlay');
        if (confirm) return;
        U.closeTopModal();
        return;
      }
      if (e.key !== 'Tab') return;
      const open = Array.prototype.slice.call(document.querySelectorAll('[data-modal]:not(.hidden)'));
      if (!open.length) return;
      const top = open[open.length - 1];
      const items = modalFocusables(top);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !top.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !top.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    });
    W.hydrateIcons(document);
  };

  W.U = U;
})(window.WGK = window.WGK || {});
