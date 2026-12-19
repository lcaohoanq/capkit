type Point = { x: number; y: number };
export function crop(
  a: Point,
  b: Point,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number };
export function strip(
  top: number,
  covered: number,
  total: number,
  viewport: number,
  pixels: number,
): { source: number; start: number; height: number };
