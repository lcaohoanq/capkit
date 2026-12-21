export function expired(d, days, now = Date.now()) {
  return (
    !!d.complete &&
    [7, 30, 90].includes(days) &&
    Number.isFinite(d.started) &&
    d.started > 0 &&
    d.started + d.elapsed < now - days * 86400000
  );
}
export function lowSpace(quota, usage) {
  return quota > 0 && quota - usage < Math.min(500e6, quota * 0.1);
}
