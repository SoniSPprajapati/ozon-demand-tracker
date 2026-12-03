/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ozon: {
          50: '#eff6ff',
          500: '#005bff',
          600: '#0047cc',
        },
      },
    },
  },
  plugins: [],
};
