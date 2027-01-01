/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        app: 'var(--bg)',
        panel: 'var(--panel)',
        panel2: 'var(--panel-2)',
        panel3: 'var(--panel-3)',
        line: 'var(--line)',
        accent: '#229ED9',
        accent2: '#2AABEE',
        muted: 'var(--text-muted)',
        soft: 'var(--text-soft)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(42,171,238,.45), 0 8px 32px rgba(34,158,217,.25)',
        card: '0 10px 30px rgba(0,0,0,.35)',
        soft: '0 4px 20px rgba(0,0,0,.25)',
      },
    },
  },
  plugins: [],
};
