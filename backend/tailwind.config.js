// Design tokens from the Campus Market Figma file.
// Colours are CSS variables (see src/tailwind.css) so one class works in light and dark mode.
// Rebuild app.css after changing markup or this file:  cd backend && npm install && npm run build:css
const color = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

module.exports = {
    content: ['../frontend/*.html', '../frontend/js/**/*.js'],
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                bg: color('bg'),
                'on-bg': color('on-bg'),
                surface: color('surface'),
                'surface-lowest': color('surface-lowest'),
                'surface-low': color('surface-low'),
                'surface-container': color('surface-container'),
                'on-surface': color('on-surface'),
                'on-surface-variant': color('on-surface-variant'),
                outline: color('outline'),
                'outline-variant': color('outline-variant'),
                primary: color('primary'),
                'on-primary': color('on-primary'),
                'primary-container': color('primary-container'),
                'on-primary-container': color('on-primary-container'),
                secondary: color('secondary'),
                'on-secondary': color('on-secondary'),
                'secondary-container': color('secondary-container'),
                'on-secondary-container': color('on-secondary-container'),
                'exchange-container': color('exchange-container'),
                'on-exchange-container': color('on-exchange-container'),
                error: color('error'),
                'error-container': color('error-container'),
                'on-error-container': color('on-error-container'),
            },
            borderRadius: { sm: '6px', DEFAULT: '8px', md: '12px', lg: '16px', full: '9999px' },
            spacing: {
                'gutter-xs': '4px', 'gutter-sm': '8px', 'gutter-md': '16px', 'gutter-lg': '24px',
                'gutter-xl': '32px', section: '56px', 'page-margin': '24px',
            },
            fontFamily: {
                display: ['"Plus Jakarta Sans"', 'sans-serif'],
                headline: ['"Plus Jakarta Sans"', 'sans-serif'],
                body: ['Geist', 'sans-serif'],
                label: ['Geist', 'sans-serif'],
                mono: ['"Geist Mono"', 'monospace'],
            },
            fontSize: {
                'display-lg': ['44px', { lineHeight: '50px', letterSpacing: '-0.75px', fontWeight: '700' }],
                'display-lg-mobile': ['32px', { lineHeight: '38px', letterSpacing: '-0.5px', fontWeight: '700' }],
                'headline-lg': ['28px', { lineHeight: '34px', letterSpacing: '-0.4px', fontWeight: '700' }],
                'headline-md': ['20px', { lineHeight: '28px', letterSpacing: '-0.2px', fontWeight: '600' }],
                'title-lg': ['18px', { lineHeight: '24px', letterSpacing: '-0.15px', fontWeight: '600' }],
                'title-md': ['15px', { lineHeight: '22px', fontWeight: '600' }],
                'body-lg': ['16px', { lineHeight: '24px', fontWeight: '400' }],
                'body-md': ['14px', { lineHeight: '20px', fontWeight: '400' }],
                'body-sm': ['12px', { lineHeight: '18px', fontWeight: '400' }],
                'label-lg': ['14px', { lineHeight: '20px', fontWeight: '500' }],
                'label-md': ['12px', { lineHeight: '16px', fontWeight: '500' }],
                'mono-md': ['14px', { lineHeight: '20px', fontWeight: '600' }],
                'mono-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '500' }],
                'mono-xs': ['11px', { lineHeight: '16px', letterSpacing: '0.8px', fontWeight: '500' }],
            },
            transitionDuration: { 'state-change': '120ms', 'surface-enter': '220ms' },
            transitionTimingFunction: { 'state-change': 'ease-out', 'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)' },
        },
    },
    plugins: [require('@tailwindcss/forms')],
};
