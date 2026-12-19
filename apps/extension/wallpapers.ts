/// <reference types="vite/client" />

// Import asset URLs only. The browser fetches the original on selection.
const originals = import.meta.glob<string>(
  "../../wallpapers/*.{jpg,jpeg,png,webp}",
  {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  },
);
const previews = import.meta.glob<string>("../../wallpaper-thumbnails/*.webp", {
  eager: true,
  query: "?url&no-inline",
  import: "default",
});
const gallery = Object.entries(originals).map(([path, url]) => {
  const key = path
    .split("/")
    .at(-1)!
    .replace(/\.[^.]+$/, "");
  const title = key
    .replaceAll("-", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
  return {
    title,
    url,
    thumbnail: previews["../../wallpaper-thumbnails/" + key + ".webp"] ?? url,
  };
});
const classics = [
  "Aurora",
  "Sunset",
  "Ocean",
  "Orchid",
  "Citrus",
  "Rose",
  "Glacier",
  "Ember",
].map((title) => {
  const url = "/wallpapers/" + title.toLowerCase() + ".svg";
  return { title, url, thumbnail: url };
});
export const wallpapers = [...gallery, ...classics];
