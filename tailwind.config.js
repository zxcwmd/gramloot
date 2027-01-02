/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070C13',
          900: '#0B111B',
          850: '#0F1724',
          800: '#141D2B',
          700: '#1C2838',
          600: '#26374B',
        },
        accent: {
          DEFAULT: '#229ED9',
          400: '#4CB8EA',
          500: '#229ED9',
          600: '#1B87BB',
        },
        muted: '#8AA0B8',
        rarity: {
          common: '#9AA7B4',
          uncommon: '#4ADE80',
          rare: '#38BDF8',
          epic: '#A855F7',
          legendary: '#F5B544',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Display',
          'Segoe UI',
          'Roboto',
          'Inter',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 40px rgba(34, 158, 217, 0.28)',
        'glow-sm': '0 0 18px rgba(34, 158, 217, 0.35)',
        card: '0 18px 40px -24px rgba(0, 0, 0, 0.9)',
        'inner-line': 'inset 0 1px 0 rgba(255,255,255,0.06)',
      },
      backgroundImage: {
        'accent-gradient': 'linear-gradient(135deg, #2FB4F0 0%, #229ED9 55%, #1769A8 100%)',
        'card-gradient': 'linear-gradient(160deg, rgba(32,46,66,0.9) 0%, rgba(20,29,43,0.95) 100%)',
        'gold-gradient': 'linear-gradient(135deg, #FFE7A3 0%, #F5B544 45%, #C77B12 100%)',
      },
      keyframes: {
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.45', transform: 'scale(1)' },
          '50%': { opacity: '0.9', transform: 'scale(1.06)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        float: 'float 4s ease-in-out infinite',
        pulseGlow: 'pulseGlow 3.4s ease-in-out infinite',
        marquee: 'marquee 32s linear infinite',
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
};
