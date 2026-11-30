/* Konfigurasi Tailwind Play CDN. Muat setelah script cdn.tailwindcss.com. */
tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Fraunces', 'Georgia', 'serif']
      },
      colors: {
        brand: {
          50: '#f1f8f9',
          100: '#dcecee',
          200: '#bddce1',
          300: '#92c3cb',
          400: '#60a2ae',
          500: '#468191',
          600: '#3a6b79',
          700: '#325864',
          800: '#2d4a54',
          900: '#294048',
          950: '#172a30'
        },
        sand: {
          50: '#fbfaf7',
          100: '#f6f2ea',
          200: '#ece4d4',
          300: '#dfd0b8'
        },
        ink: '#112a30',
        accent: {
          300: '#f6cf8a',
          400: '#efb65d',
          500: '#e9a23b',
          600: '#d48624'
        }
      },
      boxShadow: {
        soft: '0 12px 40px -12px rgba(41, 64, 72, 0.18)',
        card: '0 2px 12px rgba(41, 64, 72, 0.06)',
        float: '0 20px 50px -20px rgba(41, 64, 72, 0.35)'
      },
      borderRadius: {
        '4xl': '2rem'
      },
      maxWidth: {
        '8xl': '88rem'
      }
    }
  }
};
