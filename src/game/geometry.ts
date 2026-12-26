import type { Hex } from '../rules/hex';

export const hexCenter = ({ q, r }: Hex, size: number) => ({ x: size * Math.sqrt(3) * (q + r / 2), y: size * 1.5 * r });
export const hexCorners = (size: number) => Array.from({ length: 6 }, (_, i) => {
  const angle = Math.PI / 180 * (60 * i - 90);
  return [size * Math.cos(angle), size * Math.sin(angle)];
}).flat();

/** Round fractional axial coordinates through cube coordinates. */
export function pixelHex(x: number, y: number, size: number): Hex {
  const q = (Math.sqrt(3) / 3 * x - y / 3) / size;
  const r = (2 / 3 * y) / size;
  const s = -q - r;
  let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  else rs = -rq - rr;
  return { q: rq || 0, r: rr || 0 };
}
