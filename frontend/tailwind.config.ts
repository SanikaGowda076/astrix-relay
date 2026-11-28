import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        serif: ['"Fraunces"', 'Georgia', 'serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        canvas: 'var(--color-canvas)',
        'canvas-alt': 'var(--color-canvas-alt)',
        surface: 'var(--color-surface)',
        'surface-solid': 'var(--color-surface-solid)',
        'input-bg': 'var(--color-input-bg)',
        'surface-muted': 'var(--color-surface-muted)',
        skeleton: 'var(--color-skeleton)',
        border: 'var(--color-border)',
        'border-strong': 'var(--color-border-strong)',
        divider: 'var(--color-divider)',
        ink: 'var(--color-ink)',
        'ink-muted': 'var(--color-ink-muted)',
        'ink-subtle': 'var(--color-ink-subtle)',
        navy: 'var(--color-navy)',
        'step-upcoming': 'var(--color-step-upcoming)',
        primary: {
          DEFAULT: 'var(--color-accent)',
          hover: 'var(--color-accent-hover)',
          active: 'var(--color-accent-active)',
          soft: 'var(--color-accent-soft)',
          border: 'var(--color-accent-border)',
        },
        accent: {
          DEFAULT: 'var(--color-accent)',
          hover: 'var(--color-accent-hover)',
          soft: 'var(--color-accent-soft)',
          border: 'var(--color-accent-border)',
        },
        warning: {
          DEFAULT: 'var(--color-warning)',
          soft: 'var(--color-warning-soft)',
          border: 'var(--color-warning-border)',
        },
        danger: {
          DEFAULT: 'var(--color-danger)',
          soft: 'var(--color-danger-soft)',
          border: 'var(--color-danger-border)',
        },
        success: {
          DEFAULT: 'var(--color-success)',
          soft: 'var(--color-success-soft)',
          border: 'var(--color-success-border)',
        },
      },
      borderRadius: {
        sm: '14px',
        md: '14px',
        lg: '14px',
        xl: '14px',
        '2xl': '14px',
        '3xl': '14px',
      },
      boxShadow: {
        xs: 'none',
        sm: '0 2px 10px rgba(11, 74, 99, 0.08)',
        card: '0 8px 30px rgba(11, 74, 99, 0.12)',
        elevated: '0 14px 36px rgba(11, 74, 99, 0.16)',
      },
    },
  },
  plugins: [],
};

export default config;
