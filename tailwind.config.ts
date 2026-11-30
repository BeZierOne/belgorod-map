import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        ink: "#100f0e",
        cream: "#fdf8f0",
      },
      fontFamily: {
        bbkv: ['"BBKV Sans VF"', "var(--font-serif)", "Georgia", "serif"],
      },
      boxShadow: {
        popup: "var(--shadow-popup)",
      },
      fontFamily: {
        bbkv: ['"BBKV Sans"', "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
