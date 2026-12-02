import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        civic: {
          canvas: '#F4F4F4',
          surface: '#FFFFFF',
          well: '#ECEEF1',
          heavy: '#0F2F63',
          framing: '#0F2F63',
          muted: '#262B35',
          subtle: '#717784',
          border: '#E6E8EC',
          'border-strong': '#D4D8DF',
          blue: '#2563C9',
          'blue-hover': '#1E55B2',
          cyan: '#0B6E97',
          'cyan-glow': '#5790E6',
          crimson: '#DC2626',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        status: {
          reported: '#EFF6FF',
          'reported-text': '#1D4ED8',
          acknowledged: '#F0FDF4',
          'acknowledged-text': '#15803D',
          assigned: '#FAF5FF',
          'assigned-text': '#7E22CE',
          inprogress: '#FEFCE8',
          'inprogress-text': '#A16207',
          resolved: '#ECFDF5',
          'resolved-text': '#047857',
          rejected: '#FEF2F2',
          'rejected-text': '#B91C1C',
          reopened: '#FFF7ED',
          'reopened-text': '#C2410C',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['var(--font-onest)', 'Onest', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
