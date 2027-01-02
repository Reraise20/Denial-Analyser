/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./pages/**/*.js", "./components/**/*.js"],
  theme: {
    extend: {
      colors: {
        primary: "#89CEFF", "on-primary": "#00344D", "primary-container": "#0EA5E9", "on-primary-container": "#002336",
        secondary: "#A5CBE9", "on-secondary": "#04344C", "secondary-container": "#234B64", "on-secondary-container": "#D6ECFF",
        tertiary: "#FFB86E", "on-tertiary": "#492900", "tertiary-container": "#8A5100", "on-tertiary-container": "#FFDCBD",
        background: "#0B1321", "on-background": "#DBE2F7",
        surface: "#0B1321", "surface-container-lowest": "#060E1C", "surface-container-low": "#141C2A", "surface-container": "#18202E", "surface-container-high": "#222A39", "surface-container-highest": "#2D3544",
        "on-surface": "#DBE2F7", "on-surface-variant": "#BEC8D2", outline: "#88929B", "outline-variant": "#3E4850",
        success: "#34D399", "on-success": "#00291B", "success-container": "#064E3B", "on-success-container": "#A7F3D0",
        warning: "#FBBF24", "on-warning": "#2E1E00", "warning-container": "#452700", "on-warning-container": "#FDE68A",
        danger: "#F87171", "on-danger": "#3B0004", "danger-container": "#4A1215", "on-danger-container": "#FECACA",
        cream: "#FAF8F5",
      },
      borderRadius: { xs: "4px", sm: "6px", DEFAULT: "8px", md: "12px", lg: "16px", full: "9999px" },
      spacing: { "gutter-xs": "4px", "gutter-sm": "8px", "gutter-md": "12px", "gutter-lg": "16px", "gutter-xl": "24px", section: "32px", "page-margin": "24px" },
      fontFamily: {
        headline: ['"Wix Madefor Display"', "sans-serif"],
        body: ['"Instrument Sans"', "system-ui", "sans-serif"],
        label: ['"Instrument Sans"', "system-ui", "sans-serif"],
        mono: ['"Spline Sans Mono"', "ui-monospace", "monospace"],
      },
      fontSize: {
        "headline-lg": ["24px", { lineHeight: "30px", letterSpacing: "-0.25px", fontWeight: "600" }],
        "headline-md": ["18px", { lineHeight: "24px", letterSpacing: "-0.1px", fontWeight: "600" }],
        "title-md": ["15px", { lineHeight: "22px", fontWeight: "600" }],
        "body-md": ["14px", { lineHeight: "21px", fontWeight: "400" }],
        "body-sm": ["13px", { lineHeight: "19px", fontWeight: "400" }],
        "label-lg": ["14px", { lineHeight: "20px", letterSpacing: "0.1px", fontWeight: "600" }],
        "label-sm": ["12px", { lineHeight: "16px", letterSpacing: "0.2px", fontWeight: "500" }],
        "mono-md": ["13px", { lineHeight: "18px", fontWeight: "500" }],
        "mono-sm": ["12px", { lineHeight: "16px", fontWeight: "500" }],
      },
      transitionDuration: { DEFAULT: "120ms" },
      transitionTimingFunction: { DEFAULT: "ease-out" },
    },
  },
  plugins: [require("@tailwindcss/forms"), require("@tailwindcss/container-queries")],
};
