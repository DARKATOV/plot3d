// Sampling z = f(x, y) on a grid, automatic z range, camera projection and colour maps. Pure functions.

/** Samples f on an (n+1)×(n+1) grid. Non-finite values are kept as NaN. */
export function sample(fn, { xmin, xmax, ymin, ymax, n, t = 0 }) {
  const N = n + 1;
  const z = new Float64Array(N * N);
  for (let j = 0; j < N; j++) {
    const y = ymin + ((ymax - ymin) * j) / n;
    for (let i = 0; i < N; i++) {
      const x = xmin + ((xmax - xmin) * i) / n;
      const v = fn(x, y, t);
      z[j * N + i] = Number.isFinite(v) ? v : NaN;
    }
  }
  return { n, N, z, xmin, xmax, ymin, ymax };
}

/**
 * z range for display. Uses the full range unless a few extreme values (poles such as 1/x) would
 * flatten everything else; then it trims to the 2nd–98th percentile.
 */
export function autoRange(z) {
  const vals = [...z].filter(Number.isFinite).sort((a, b) => a - b);
  if (!vals.length) return null;
  const q = (p) => vals[Math.min(vals.length - 1, Math.max(0, Math.round(p * (vals.length - 1))))];
  let lo = vals[0], hi = vals.at(-1);
  const core = q(0.98) - q(0.02);
  if (core > 0 && hi - lo > 8 * core) {
    lo = q(0.02);
    hi = q(0.98);
  }
  if (hi === lo) {
    const pad = Math.abs(hi) * 0.5 || 1;
    lo -= pad;
    hi += pad;
  }
  return { zmin: lo, zmax: hi, valid: vals.length };
}

/**
 * Camera: rotates around the vertical axis by `az`, tilts by `el` (radians) and applies a light
 * perspective. Input is a point in the unit cube [-1, 1]³; output is screen x/y and depth.
 */
export function makeCamera({ az, el, zoom = 1, width, height, perspective = 4 }) {
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const scale = (Math.min(width, height) / 3.7) * zoom;
  const cx = width / 2, cy = height * 0.46;
  return (x, y, z) => {
    const x1 = ca * x - sa * y;
    const y1 = sa * x + ca * y;
    const depth = ce * y1 - se * z; // larger = farther
    const up = se * y1 + ce * z;
    const k = perspective / (perspective + depth);
    return { sx: cx + x1 * scale * k, sy: cy - up * scale * k, depth };
  };
}

const MAPS = {
  viridis: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'],
  terreno: ['#1f4e79', '#2e86ab', '#7cb46b', '#d9c27a', '#8c5a3c', '#f2efe9'],
  'frio-calor': ['#2c4f9e', '#7fa6d9', '#eeeeee', '#e58a6b', '#b0281f'],
  magma: ['#000004', '#51127c', '#b73779', '#fc8961', '#fcfdbf'],
};
export const COLORMAPS = { viridis: 'Viridis', terreno: 'Terreno', 'frio-calor': 'Frío–calor', magma: 'Magma' };

const hex = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));

/** RGB array for t in [0, 1] on a named colour map. */
export function colorAt(name, t) {
  const stops = MAPS[name] ?? MAPS.viridis;
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  const f = u - i;
  const a = hex(stops[i]), b = hex(stops[i + 1]);
  return a.map((v, k) => Math.round(v + (b[k] - v) * f));
}

/** CSS gradient for a colour map legend. */
export const gradientCSS = (name) => `linear-gradient(to top, ${(MAPS[name] ?? MAPS.viridis).join(', ')})`;

/** "Nice" tick values covering [lo, hi], about `count` of them. */
export function ticks(lo, hi, count = 5) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}
