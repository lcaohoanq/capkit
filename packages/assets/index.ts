/// <reference types="vite/client" />

// Import asset URLs only. The browser fetches the original on selection.
const originals = import.meta.glob<string>(
  "./wallpapers/*.{jpg,jpeg,png,webp,svg}",
  {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  },
);
const previews = import.meta.glob<string>("./wallpaper-thumbnails/*.webp", {
  eager: true,
  query: "?url&no-inline",
  import: "default",
});
// Keep the original SVG collection after the photographic presets.
export const wallpapers = Object.entries(originals)
  .sort(([a], [b]) => Number(a.endsWith(".svg")) - Number(b.endsWith(".svg")))
  .map(([path, url]) => {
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
      thumbnail: previews["./wallpaper-thumbnails/" + key + ".webp"] ?? url,
    };
  });
