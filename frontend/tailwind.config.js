/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        /* Municipal enamel teal — the brand voice: signage on a public
           noticeboard. Deliberately not a default UI blue. */
        teal: {
          50: '#E8F2F0',
          100: '#CADFDB',
          200: '#9DC4BE',
          300: '#6BA59D',
          400: '#3F857C',
          500: '#0B5C54',
          600: '#094B45',
          700: '#073B36',
          800: '#052B28',
          900: '#031C1A',
        },
        /* Marigold — garlands, kolam powder, auto-rickshaw yellow. Accent only. */
        marigold: {
          50: '#FDF4E3',
          100: '#FAE6BF',
          200: '#F5CE84',
          300: '#EFB549',
          400: '#E39A1E',
          500: '#C47F0F',
          600: '#9C630A',
        },
        /* Limewashed concrete neutrals, greened slightly so they sit with teal. */
        stone: {
          50: '#F7F9F8',
          100: '#EFF2F0',
          200: '#DDE4E2',
          300: '#C3CECB',
          400: '#97A5A2',
          500: '#6E7C79',
          600: '#4F5C59',
          700: '#384341',
          800: '#242E2C',
          900: '#0E1C1A',
        },
        surface: '#EFF2F0',
        paper: '#FFFFFF',
        ink: '#0E1C1A',

        /* Semantic status hues — one hue per lifecycle state, used everywhere. */
        status: {
          processing: '#7C5CD6',
          submitted: '#D98A0B',
          acknowledged: '#2E6BB8',
          progress: '#0E7490',
          resolved: '#157F4A',
          closed: '#5B6B6A',
          merged: '#6B5E8A',
          failed: '#B4232A',
        },
        severity: {
          low: '#157F4A',
          medium: '#D98A0B',
          high: '#C1440E',
          critical: '#A21125',
        },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Public Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        eyebrow: ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.14em' }],
        micro: ['0.75rem', { lineHeight: '1.05rem', letterSpacing: '0.01em' }],
        'display-sm': ['1.75rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        'display-md': ['2.35rem', { lineHeight: '1.05', letterSpacing: '-0.025em' }],
        'display-lg': ['3.25rem', { lineHeight: '0.98', letterSpacing: '-0.03em' }],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.25rem',
        '3xl': '1.75rem',
      },
      boxShadow: {
        card: '0 1px 2px rgba(14,28,26,0.04), 0 10px 26px -14px rgba(14,28,26,0.16)',
        lift: '0 2px 6px rgba(14,28,26,0.05), 0 22px 44px -20px rgba(14,28,26,0.22)',
        hair: 'inset 0 0 0 1px rgba(14,28,26,0.07)',
        'hair-strong': 'inset 0 0 0 1px rgba(14,28,26,0.12)',
        rail: '0 0 0 4px rgba(11,92,84,0.10)',
      },
      spacing: {
        18: '4.5rem',
        22: '5.5rem',
      },
      maxWidth: {
        shell: '78rem',
        prose: '42rem',
      },
      transitionTimingFunction: {
        civic: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-160% 0' },
          '100%': { backgroundPosition: '260% 0' },
        },
        'rail-flow': {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(400%)' },
        },
        'node-pulse': {
          '0%,100%': { boxShadow: '0 0 0 0 rgba(124,92,214,0.55)' },
          '50%': { boxShadow: '0 0 0 9px rgba(124,92,214,0)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.9) translateY(4px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'count-roll': {
          '0%': { transform: 'translateY(60%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        spin: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        shimmer: 'shimmer 1.6s linear infinite',
        'rail-flow': 'rail-flow 1.5s linear infinite',
        'node-pulse': 'node-pulse 1.5s ease-out infinite',
        'pop-in': 'pop-in 0.28s cubic-bezier(0.22,1,0.36,1) both',
        'slide-up': 'slide-up 0.32s cubic-bezier(0.22,1,0.36,1) both',
        'slide-in-right': 'slide-in-right 0.28s cubic-bezier(0.22,1,0.36,1) both',
        'fade-in': 'fade-in 0.25s ease-out both',
        'count-roll': 'count-roll 0.24s cubic-bezier(0.22,1,0.36,1) both',
      },
    },
  },
  plugins: [],
};
