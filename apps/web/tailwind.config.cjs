/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ayten: {
          ink: '#14201d',
          'ink-soft': '#394640',
          paper: '#f4eee3',
          'paper-deep': '#e8dfd0',
          card: '#fffdf8',
          teal: '#1c6b64',
          'teal-deep': '#0e3b37',
          clay: '#c45a35',
          blue: '#2d5a86',
          mustard: '#dfa63c',
          line: '#d5cbbb',
          leaf: '#a9b8a6',
        },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 22px 55px -38px rgba(20, 32, 29, 0.65)',
      },
    },
  },
  plugins: [],
};
