/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f1f0ff",
          100: "#e3e0ff",
          200: "#c7c1ff",
          300: "#a598ff",
          400: "#8570ff",
          500: "#6c4dff",
          600: "#5a35f0",
          700: "#4a29c9",
          800: "#3c22a1",
          900: "#301c7f",
        },
      },
    },
  },
  plugins: [],
};
