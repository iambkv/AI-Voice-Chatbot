/** @type {import('tailwindcss').Config} */
const brand = {
  50: "#f4f2ff",
  100: "#ebe7ff",
  200: "#d8d0ff",
  300: "#b9a9ff",
  400: "#9479ff",
  500: "#7350ff",
  600: "#6136f5",
  700: "#5127d9",
  800: "#4322b0",
  900: "#381f8c",
  950: "#20115a",
};

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      // "indigo" is aliased to the brand palette so every existing indigo-* class matches.
      colors: { brand, indigo: brand },
      boxShadow: {
        soft: "0 1px 2px rgba(16,24,40,0.04), 0 8px 24px -12px rgba(16,24,40,0.12)",
        glow: "0 12px 40px -12px rgba(115,80,255,0.6)",
      },
      keyframes: {
        "orb-pulse": {
          "0%, 100%": { transform: "scale(1)" },
          "50%": { transform: "scale(1.07)" },
        },
        "orb-ring": {
          "0%": { transform: "scale(0.85)", opacity: "0.45" },
          "100%": { transform: "scale(1.35)", opacity: "0" },
        },
        wave: {
          "0%, 100%": { height: "8px" },
          "50%": { height: "30px" },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "orb-pulse": "orb-pulse 1.4s ease-in-out infinite",
        "orb-ring": "orb-ring 2.2s ease-out infinite",
        wave: "wave 0.9s ease-in-out infinite",
        "spin-slow": "spin 3s linear infinite",
        "fade-up": "fade-up 0.25s ease-out both",
      },
    },
  },
  plugins: [],
};
