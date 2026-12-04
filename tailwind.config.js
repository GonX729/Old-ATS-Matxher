/** @type {import('tailwindcss').Config} */
export default {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cobalt: { 50: '#edf6f0', 100: '#daede1', 200: '#b8dcc8', 500: '#38926c', 600: '#176449', 700: '#10523b', 800: '#0b402f' },
        ink: { DEFAULT: '#102418', soft: '#334e3e', muted: '#5a7665' },
        line: '#dce4dc',
      },
      fontFamily: { sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'] },
    },
  },
  plugins: [],
};
