import { compile, ParseError } from './parser.js';
import { sample, autoRange, COLORMAPS, gradientCSS } from './surface.js';
import { render } from './render.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#plot');
const form = $('#form');

const DEFAULT_VIEW = { az: -0.7, el: 0.55, zoom: 1 };
const view = { ...DEFAULT_VIEW };
let fn = null;
let surf = null;
let range = null;
let t = 0;
let playing = false;
let frame = 0;

const num = (v) => Number(String(v).trim().replace(',', '.'));

for (const [value, label] of Object.entries(COLORMAPS)) $('#cmap').append(new Option(label, value));

function readBounds() {
  const b = Object.fromEntries(['xmin', 'xmax', 'ymin', 'ymax'].map((k) => [k, num(form[k].value)]));
  if (Object.values(b).some((v) => !Number.isFinite(v))) throw new RangeError('Revisa el rango: escribe números en x e y.');
  if (b.xmin >= b.xmax || b.ymin >= b.ymax) throw new RangeError('En el rango, «desde» tiene que ser menor que «hasta».');
  return b;
}

function showError(msg) {
  const err = $('#expr-error');
  err.textContent = msg;
  err.hidden = !msg;
  $('#expr').setAttribute('aria-invalid', String(Boolean(msg)));
}

/** Recompiles and resamples; returns false if something is invalid. */
function rebuild() {
  try {
    fn = compile($('#expr').value);
    const bounds = readBounds();
    const n = Number($('#n').value);
    surf = sample(fn, { ...bounds, n: playing ? Math.min(n, 70) : n, t });
    if ($('#zauto').checked) {
      range = autoRange(surf.z);
      if (!range) throw new RangeError('La función no está definida en ningún punto de este rango. Prueba con otro rango.');
      form.zmin.value = String(Number(range.zmin.toPrecision(4)));
      form.zmax.value = String(Number(range.zmax.toPrecision(4)));
    } else {
      range = { zmin: num(form.zmin.value), zmax: num(form.zmax.value) };
      if (!(range.zmax > range.zmin)) throw new RangeError('La altura z: «desde» tiene que ser menor que «hasta».');
    }
    showError('');
    $('#anim').hidden = !fn.uses.has('t');
    if (!fn.uses.has('t') && playing) togglePlay(false);
    return true;
  } catch (e) {
    showError(e instanceof ParseError || e instanceof RangeError ? e.message : `No se pudo dibujar: ${e.message}`);
    return false;
  }
}

function draw() {
  if (!surf) return;
  render(canvas, surf, range, view, { colormap: $('#cmap').value, wireframe: $('#wire').checked });
  $('#ramp').style.background = gradientCSS($('#cmap').value);
  $('#zmax-label').textContent = `z = ${Number(range.zmax.toPrecision(3))}`.replace('.', ',');
  $('#zmin-label').textContent = `z = ${Number(range.zmin.toPrecision(3))}`.replace('.', ',');
  canvas.setAttribute('aria-label', `Gráfica 3D de z = ${$('#expr').value}, con x de ${form.xmin.value} a ${form.xmax.value} e y de ${form.ymin.value} a ${form.ymax.value}`);
}

let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; draw(); });
}

function update({ push = true } = {}) {
  if (rebuild()) {
    schedule();
    if (push) saveURL();
  }
  markPreset();
}

// ---------- URL ----------
function saveURL() {
  const q = new URLSearchParams({ f: $('#expr').value });
  for (const k of ['xmin', 'xmax', 'ymin', 'ymax']) q.set(k, form[k].value);
  if (!$('#zauto').checked) { q.set('zmin', form.zmin.value); q.set('zmax', form.zmax.value); }
  if ($('#cmap').value !== 'viridis') q.set('c', $('#cmap').value);
  history.replaceState(null, '', `?${q}`);
}

function loadURL() {
  const q = new URLSearchParams(location.search);
  if (q.has('f')) $('#expr').value = q.get('f');
  for (const k of ['xmin', 'xmax', 'ymin', 'ymax']) if (q.has(k)) form[k].value = q.get(k);
  if (q.has('zmin') && q.has('zmax')) {
    $('#zauto').checked = false;
    $('#zmanual').hidden = false;
    form.zmin.value = q.get('zmin');
    form.zmax.value = q.get('zmax');
  }
  if (COLORMAPS[q.get('c')]) $('#cmap').value = q.get('c');
}

// ---------- presets ----------
function markPreset() {
  document.querySelectorAll('.presets button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.f === $('#expr').value)));
}
document.querySelectorAll('.presets button').forEach((b) => b.addEventListener('click', () => {
  $('#expr').value = b.dataset.f;
  const r = b.dataset.range ?? '10';
  form.xmin.value = form.ymin.value = `-${r}`;
  form.xmax.value = form.ymax.value = r;
  $('#zauto').checked = true;
  $('#zmanual').hidden = true;
  update();
  if (b.dataset.f.includes('t)') && !playing) togglePlay(true);
}));

// ---------- animation ----------
function togglePlay(on = !playing) {
  playing = on;
  $('#play').setAttribute('aria-pressed', String(on));
  $('#play').textContent = on ? 'Pausar' : 'Animar t';
  cancelAnimationFrame(frame);
  if (!on) { rebuild(); schedule(); return; }
  let last = performance.now();
  const step = (now) => {
    t += (now - last) / 1000;
    last = now;
    if (rebuild()) draw();
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
$('#play').addEventListener('click', () => togglePlay());
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) $('#play').textContent = 'Animar t (movimiento reducido)';

// ---------- rotate and zoom ----------
const pointers = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoomBy(d / pinch);
    pinch = d;
    return;
  }
  view.az -= (e.clientX - prev.x) * 0.008;
  view.el = Math.max(-1.5, Math.min(1.5, view.el + (e.clientY - prev.y) * 0.008));
  schedule();
});
const release = (e) => { pointers.delete(e.pointerId); pinch = 0; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
function zoomBy(f) {
  view.zoom = Math.max(0.3, Math.min(5, view.zoom * f));
  schedule();
}
canvas.addEventListener('keydown', (e) => {
  const k = { ArrowLeft: () => { view.az += 0.1; }, ArrowRight: () => { view.az -= 0.1; }, ArrowUp: () => { view.el = Math.min(1.5, view.el + 0.1); }, ArrowDown: () => { view.el = Math.max(-1.5, view.el - 0.1); }, '+': () => zoomBy(1.15), '=': () => zoomBy(1.15), '-': () => zoomBy(1 / 1.15) }[e.key];
  if (k) { e.preventDefault(); k(); schedule(); }
});

// ---------- form ----------
form.addEventListener('submit', (e) => { e.preventDefault(); update(); });
let typing;
$('#expr').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(update, 350); });
for (const k of ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax']) form[k].addEventListener('change', () => update());
$('#zauto').addEventListener('change', () => { $('#zmanual').hidden = $('#zauto').checked; update(); });
$('#n').addEventListener('input', () => { $('#n-out').textContent = $('#n').value; update({ push: false }); });
$('#cmap').addEventListener('change', () => { schedule(); saveURL(); });
$('#wire').addEventListener('change', schedule);
$('#reset').addEventListener('click', () => { Object.assign(view, DEFAULT_VIEW); schedule(); });
$('#png').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = 'superficie.png';
  a.click();
});
new ResizeObserver(schedule).observe(canvas);

loadURL();
update({ push: false });
