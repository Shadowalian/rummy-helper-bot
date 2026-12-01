/** Colors are CSS variables (RGB triplets) so light/dark themes swap in one place: src/index.css */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        felt: v('felt'),
        panel: v('panel'),
        raised: v('raised'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        brass: v('brass'),
        good: v('good'),
        hot: v('hot'),
        card: v('card'),
        cardred: v('card-red'),
        cardblack: v('card-black'),
        suitred: v('suit-red'),
        onhot: v('on-hot'),
        ongood: v('on-good'),
      },
      fontFamily: {
        display: ['"Barlow Condensed"', '"Arial Narrow"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      gridTemplateColumns: { 14: 'repeat(14, minmax(0, 1fr))' },
    },
  },
  plugins: [],
};
