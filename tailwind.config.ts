import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "var(--font-inter)", "system-ui", "sans-serif"],
        arabic: ["var(--font-amiri)", "serif"],
        urdu: ["var(--font-noto-nastaliq)", "serif"],
      },
      colors: {
        obsidian: {
          950: "#07080B",
          900: "#0B0D12",
          850: "#11141C",
          800: "#171B24",
          700: "#232836",
        },
        gold: {
          100: "#FFF6E3",
          200: "#F6DFB0",
          300: "#EBC882",
          400: "#DFB565",
          500: "#C99A49",
          600: "#9E732E",
        },
      },
      boxShadow: {
        "gold-glow": "0 0 28px rgba(235, 200, 130, 0.28)",
        "gold-pin": "0 0 18px rgba(235, 200, 130, 0.75)",
        "glass-sheet": "0 -12px 48px rgba(0, 0, 0, 0.65)",
      },
    },
  },
  plugins: [],
};

export default config;
