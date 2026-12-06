/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Warm Karnataka Palette: Hampi stone, Western Ghats green, Mysore palace gold
        hampi: {
          50: '#FBF7F0',
          100: '#F5EFE6',
          200: '#E8D9C5',
          500: '#A0522D',
          700: '#6D3B22',
          900: '#3E2723',
        },
        ghats: {
          50: '#EDF6F0',
          100: '#D8F3DC',
          500: '#2D6A4F',
          700: '#1B4332',
          900: '#0F291E',
        },
        mysore: {
          100: '#FEF5D4',
          400: '#F5C451',
          500: '#D4AF37',
          700: '#A67C00',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
