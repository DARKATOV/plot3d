// Draws a sampled surface on a 2D canvas with the painter's algorithm and Lambert shading.
import { makeCamera, colorAt, ticks } from './surface.js';

const THEME = { ink: '#1d2b25', ink2: '#5b6a62', grid: 'rgba(29, 43, 37, 0.14)', bg: '#ffffff', label: 'italic 15px "STIX Two Text", Georgia, serif', tick: '12px "Public Sans", system-ui, sans-serif' };
const Z_SCALE = 0.75;
const LIGHT = normalize([-0.4, -0.5, 0.75]);

function normalize(v) {
  const l = Math.hypot(...v) || 1;
  return v.map((c) => c / l);
}

const fmt = (v) => (Math.abs(v) >= 1000 || (Math.abs(v) < 0.01 && v !== 0) ? v.toExponential(1) : String(Number(v.toPrecision(3)))).replace('.', ',');

/**
 * Renders `surf` (from sample) into `canvas`. `view` holds az, el, zoom; `range` zmin/zmax;
 * `style` holds colormap and wireframe.
 */
export function render(canvas, surf, range, view, style) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = THEME.bg;
  ctx.fillRect(0, 0, w, h);

  const cam = makeCamera({ ...view, width: w, height: h });
  const { N, z, xmin, xmax, ymin, ymax } = surf;
  const { zmin, zmax } = range;
  const X = (x) => (2 * (x - xmin)) / (xmax - xmin) - 1;
  const Y = (y) => (2 * (y - ymin)) / (ymax - ymin) - 1;
  const Z = (v) => Z_SCALE * ((2 * (v - zmin)) / (zmax - zmin) - 1);

  drawFloorAndAxes(ctx, cam, { xmin, xmax, ymin, ymax, zmin, zmax }, X, Y, Z);

  // project every grid point once
  const pts = new Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const v = z[k];
      if (!Number.isFinite(v) || v < zmin || v > zmax) { pts[k] = null; continue; }
      const wx = -1 + (2 * i) / (N - 1), wy = -1 + (2 * j) / (N - 1), wz = Z(v);
      pts[k] = { ...cam(wx, wy, wz), wx, wy, wz, v };
    }
  }

  const quads = [];
  for (let j = 0; j < N - 1; j++) {
    for (let i = 0; i < N - 1; i++) {
      const a = pts[j * N + i], b = pts[j * N + i + 1], c = pts[(j + 1) * N + i + 1], d = pts[(j + 1) * N + i];
      if (!a || !b || !c || !d) continue;
      // normal from the diagonals, in world space
      const u = [c.wx - a.wx, c.wy - a.wy, c.wz - a.wz];
      const t = [d.wx - b.wx, d.wy - b.wy, d.wz - b.wz];
      const nrm = normalize([u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]);
      const lambert = Math.abs(nrm[0] * LIGHT[0] + nrm[1] * LIGHT[1] + nrm[2] * LIGHT[2]);
      quads.push({ a, b, c, d, depth: (a.depth + b.depth + c.depth + d.depth) / 4, t: ((a.v + b.v + c.v + d.v) / 4 - zmin) / (zmax - zmin), shade: 0.45 + 0.55 * lambert });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);

  ctx.lineJoin = 'round';
  for (const q of quads) {
    const [r, g, bl] = colorAt(style.colormap, q.t).map((c) => Math.round(c * q.shade));
    const fill = `rgb(${r},${g},${bl})`;
    ctx.beginPath();
    ctx.moveTo(q.a.sx, q.a.sy);
    ctx.lineTo(q.b.sx, q.b.sy);
    ctx.lineTo(q.c.sx, q.c.sy);
    ctx.lineTo(q.d.sx, q.d.sy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = style.wireframe ? 0.6 : 0.8;
    ctx.strokeStyle = style.wireframe ? 'rgba(255,255,255,0.45)' : fill;
    ctx.stroke();
  }
  return { drawn: quads.length };
}

function drawFloorAndAxes(ctx, cam, b, X, Y, Z) {
  const floor = -Z_SCALE;
  const line = (p, q, color = THEME.grid, width = 1) => {
    ctx.beginPath(); ctx.moveTo(p.sx, p.sy); ctx.lineTo(q.sx, q.sy);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  const xt = ticks(b.xmin, b.xmax, 5), yt = ticks(b.ymin, b.ymax, 5), zt = ticks(b.zmin, b.zmax, 4);
  for (const v of xt) line(cam(X(v), -1, floor), cam(X(v), 1, floor));
  for (const v of yt) line(cam(-1, Y(v), floor), cam(1, Y(v), floor));
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x, y, p: cam(x, y, floor) }));
  for (let i = 0; i < 4; i++) line(corners[i].p, corners[(i + 1) % 4].p, THEME.ink2, 1);

  // vertical axis on the farthest floor corner, so it stays behind the surface
  const back = corners.reduce((m, c) => (c.p.depth > m.p.depth ? c : m));
  line(cam(back.x, back.y, floor), cam(back.x, back.y, Z_SCALE), THEME.ink2, 1);
  for (const v of zt) {
    const p = cam(back.x, back.y, Z(v));
    line(cam(back.x, back.y, Z(v)), cam(back.x * 0.94, back.y, Z(v)), THEME.grid, 1);
    tick(ctx, fmt(v), p.sx - 8, p.sy + 4, 'right');
  }

  // x ticks on the nearer y edge, y ticks on the nearer x edge
  const nearY = cam(0, -1, floor).depth < cam(0, 1, floor).depth ? -1 : 1;
  const nearX = cam(-1, 0, floor).depth < cam(1, 0, floor).depth ? -1 : 1;
  for (const v of xt) { const p = cam(X(v), nearY * 1.12, floor); tick(ctx, fmt(v), p.sx, p.sy + 4, 'center'); }
  for (const v of yt) { const p = cam(nearX * 1.12, Y(v), floor); tick(ctx, fmt(v), p.sx, p.sy + 4, 'center'); }
  ctx.font = THEME.label;
  ctx.fillStyle = THEME.ink;
  ctx.textAlign = 'center';
  const lx = cam(0, nearY * 1.3, floor), ly = cam(nearX * 1.3, 0, floor), lz = cam(back.x, back.y, Z_SCALE + 0.12);
  ctx.fillText('x', lx.sx, lx.sy + 6);
  ctx.fillText('y', ly.sx, ly.sy + 6);
  ctx.fillText('z', lz.sx, lz.sy);
}

function tick(ctx, text, x, y, align) {
  ctx.font = THEME.tick;
  ctx.fillStyle = THEME.ink2;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}
