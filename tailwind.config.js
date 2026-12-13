/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './components/**/*.{js,vue,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue',
    './plugins/**/*.{js,ts}',
    // Les couleurs des personnages sont définies dans utils/games.ts
    './utils/**/*.ts',
    './app.vue',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}
