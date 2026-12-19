export function crop(a, b, width, height) {
  const edge = (v, max) => Math.round(Math.max(0, Math.min(max, v * max)));
  const x = edge(Math.min(a.x, b.x), width),
    y = edge(Math.min(a.y, b.y), height);
  return {
    x,
    y,
    w: edge(Math.max(a.x, b.x), width) - x,
    h: edge(Math.max(a.y, b.y), height) - y,
  };
}
export function strip(top, covered, total, viewport, pixels) {
  const scale = pixels / viewport;
  const start = Math.round(covered * scale),
    end = Math.round(Math.min(total, top + viewport) * scale);
  const source = start - Math.round(top * scale);
  if (source < 0 || end <= start || source + end - start > pixels)
    throw Error("Page moved while capturing. Retry on a stable page.");
  return { source, start, height: end - start };
}
