module.exports = {
  plugins: [
    require("tailwindcss")({
      content: ["./apps/{editor,extension,playground}/**/*.tsx", "./packages/**/*.tsx"],
      corePlugins: { preflight: false },
    }),
  ],
};
