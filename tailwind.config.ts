import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "PingFang SC",
          "Hiragino Sans GB",
          "Microsoft YaHei",
          "Noto Sans SC",
          "sans-serif",
        ],
        display: [
          "Georgia",
          "Times New Roman",
          "PingFang SC",
          "Songti SC",
          "Microsoft YaHei",
          "serif",
        ],
      },
      colors: {
        ink: "#0f0f12",
        mist: "#f4f2ef",
        clay: "#c4a484",
        rose: "#b76e79",
        sage: "#6b7f6a",
      },
      boxShadow: {
        soft: "0 18px 50px -12px rgba(15, 15, 18, 0.18)",
      },
    },
  },
  plugins: [],
};

export default config;
