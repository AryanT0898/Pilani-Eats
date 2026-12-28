export type Point = { lat: number; lng: number };

/** Straight-line distance in metres. */
export function metresBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export const distanceText = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);

/** Anything arriving over the network is checked before it touches the map. */
export function readPoint(x: unknown): (Point & { age: number }) | null {
  if (typeof x !== "object" || x === null) return null;
  const { lat, lng, age } = x as Record<string, unknown>;
  const ok = typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return ok ? { lat, lng, age: typeof age === "number" && age > 0 ? age : 0 } : null;
}
