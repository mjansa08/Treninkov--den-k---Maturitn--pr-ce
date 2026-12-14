/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./mobile/**/*.{js,ts,jsx,tsx,html}",
  ],
  theme: {
    extend: {
      colors: {
        white: '#ffffff',
        zinc: {
          50: '#f7f7f5',
          100: '#ededeb',
          200: '#dfdfe2',
          300: '#c4c7d0',
          400: '#9ba1b0',
          500: '#6e7485',
          600: '#4b505e',
          700: '#292e3b',
          800: '#1d212a',
          900: '#171a21',
          950: '#0b0c0f',
        },
        surface: {
          app: 'var(--bg-app)',
          panel: 'var(--bg-panel)',
          card: 'var(--bg-card)',
          elevated: 'var(--bg-elevated)',
          input: 'var(--bg-input)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          strong: 'var(--accent-soft-strong)',
          column: 'var(--accent-column)',
          border: 'var(--accent-border)',
        },
      },
      borderRadius: {
        lg: '10px',
        xl: '14px',
        '2xl': '16px',
      },
      fontFamily: {
        sans: ['Geist', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['Geist Mono', 'JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}
