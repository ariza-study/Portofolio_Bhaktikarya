/* Dijalankan sebelum body dirender agar tidak ada "flash" tema terang. */
(function () {
  try {
    var stored = localStorage.getItem('bhakti_theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (error) {
    /* localStorage bisa diblokir; abaikan. */
  }
})();
