module.exports = {
  plugins: [
    require("tailwindcss")({
      content: ["./apps/**/*.tsx", "./packages/**/*.tsx"],
      corePlugins: { preflight: false },
    }),
  ],
};
