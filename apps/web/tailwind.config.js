const v = (name) => `rgb(var(${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Public scale: 13 / 14 / 17 / 20 / 28 / 40 / 56 / 68. Nothing under 13px
    // (table headers use the 12px .th helper).
    fontSize: {
      xs: ['13px', { lineHeight: '1.5' }],
      sm: ['14px', { lineHeight: '1.5' }],
      base: ['17px', { lineHeight: '1.6' }],
      lg: ['20px', { lineHeight: '1.35' }],
      xl: ['28px', { lineHeight: '1.2' }],
      '2xl': ['40px', { lineHeight: '1.08' }],
      '3xl': ['56px', { lineHeight: '1.02' }],
      '4xl': ['68px', { lineHeight: '1.0' }],
    },
    // Shape: 4px on inputs/buttons, 0 on images; pills only for dots.
    borderRadius: {
      none: '0px',
      sm: '4px',
      DEFAULT: '4px',
      md: '4px',
      lg: '4px',
      xl: '4px',
      '2xl': '4px',
      '3xl': '4px',
      full: '9999px',
    },
    // Elevation is reserved for popovers and modals only.
    boxShadow: {
      none: 'none',
      sm: 'none',
      DEFAULT: 'none',
      md: 'none',
      lg: 'none',
      xl: 'none',
      '2xl': 'none',
      soft: 'none',
      card: 'none',
      inner: 'none',
      pop: 'var(--shadow-pop)',
      lift: 'var(--shadow-pop)',
    },
    extend: {
      colors: {
        // Semantic public tokens.
        paper: v('--c-paper'),
        surface: v('--c-surface'),
        sunk: v('--c-sunk'),
        rule: v('--c-rule'),
        flame: {
          DEFAULT: v('--c-flame'),
          hover: v('--c-flame-hover'),
          ink: v('--c-flame-ink'),
        },
        error: {
          DEFAULT: v('--c-error'),
          bg: v('--c-error-bg'),
        },
        // Legacy aliases (remapped inside .pub so any leftover class follows the new palette).
        forest: {
          950: v('--c-forest-950'),
          900: v('--c-forest-900'),
          800: v('--c-forest-800'),
          700: v('--c-forest-700'),
          600: v('--c-forest-600'),
          500: v('--c-forest-500'),
          400: v('--c-forest-400'),
          300: v('--c-forest-300'),
          200: v('--c-forest-200'),
          100: v('--c-forest-100'),
        },
        ivory: {
          50: v('--c-ivory-50'),
          100: v('--c-ivory-100'),
          200: v('--c-ivory-200'),
          300: v('--c-ivory-300'),
          400: v('--c-ivory-400'),
        },
        gold: {
          700: v('--c-gold-700'),
          600: v('--c-gold-600'),
          500: v('--c-gold-500'),
          400: v('--c-gold-400'),
          300: v('--c-gold-300'),
          100: v('--c-gold-100'),
        },
        ink: {
          950: v('--c-ink-950'),
          900: v('--c-ink-900'),
          800: v('--c-ink-800'),
          700: v('--c-ink-700'),
          600: v('--c-ink-600'),
          500: v('--c-ink-500'),
          400: v('--c-ink-400'),
        },
        terracotta: {
          700: v('--c-terracotta-700'),
          600: v('--c-terracotta-600'),
          500: v('--c-terracotta-500'),
          100: v('--c-terracotta-100'),
        },
        indigo: {
          700: v('--c-indigo-700'),
          600: v('--c-indigo-600'),
          500: v('--c-indigo-500'),
          100: v('--c-indigo-100'),
        },
        acid: v('--c-acid'),
        'acid-ink': v('--c-acid-ink'),
        ember: v('--c-ember'),
        bone: v('--c-bone'),
        line: v('--c-line'),
        mist: {
          400: v('--c-mist-400'),
          500: v('--c-mist-500'),
          600: v('--c-mist-600'),
        },
        night: {
          950: v('--c-night-950'),
          900: v('--c-night-900'),
          850: v('--c-night-850'),
          800: v('--c-night-800'),
          700: v('--c-night-700'),
        },
        scrim: v('--c-scrim'),
        onphoto: v('--c-onphoto'),
        'onphoto-accent': v('--c-onphoto-accent'),
        scene: {
          rest: v('--scene-rest-top'),
          fest: v('--scene-fest-top'),
          ember: v('--scene-ember'),
        },
      },
      fontFamily: {
        display: ['"Instrument Sans Variable"', '"Instrument Sans"', '"Noto Sans Malayalam"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans Variable"', '"Instrument Sans"', '"Noto Sans Malayalam"', 'system-ui', 'sans-serif'],
        ml: ['"Noto Sans Malayalam"', '"Instrument Sans Variable"', 'sans-serif'],
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(10px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        'fade-up': 'fade-up 0.4s ease-out both',
      },
    },
  },
  plugins: [],
};
