import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample, autoRange, makeCamera, colorAt, ticks } from '../../src/surface.js';
import { compile } from '../../src/parser.js';

const grid = { xmin: -1, xmax: 1, ymin: -2, ymax: 2, n: 4 };

test('sample covers the grid corners and keeps NaN for undefined points', () => {
  const s = sample(compile('x + 10y'), grid);
  assert.equal(s.N, 5);
  assert.equal(s.z[0], -21);
  assert.equal(s.z[s.z.length - 1], 21);
  const holes = sample(compile('sqrt(x)'), grid);
  assert.ok(Number.isNaN(holes.z[0]));
  assert.equal(holes.z[4], 1);
});

test('autoRange uses the full range for smooth functions', () => {
  const r = autoRange(sample(compile('x^2 + y^2'), grid).z);
  assert.equal(r.zmin, 0);
  assert.equal(r.zmax, 5);
});

test('autoRange trims poles and pads flat surfaces', () => {
  const z = Float64Array.from({ length: 200 }, (_, i) => (i === 0 ? 1e9 : Math.sin(i)));
  const r = autoRange(z);
  assert.ok(r.zmax < 2, `zmax ${r.zmax}`);
  const flat = autoRange(Float64Array.from([3, 3, 3]));
  assert.ok(flat.zmin < 3 && flat.zmax > 3);
  assert.equal(autoRange(Float64Array.from([NaN])), null);
});

test('camera: centre maps to the centre, nearer points have smaller depth', () => {
  const cam = makeCamera({ az: 0.6, el: 0.5, width: 400, height: 300 });
  const c = cam(0, 0, 0);
  assert.equal(c.sx, 200);
  assert.equal(c.sy, 300 * 0.46);
  const top = cam(0, 0, 1);
  assert.ok(top.sy < c.sy, 'z up goes up on screen');
  const front = makeCamera({ az: 0, el: 0, width: 400, height: 300 });
  assert.ok(front(0, -1, 0).depth < front(0, 1, 0).depth);
});

test('colour maps interpolate between stops and clamp', () => {
  assert.deepEqual(colorAt('viridis', 0), [0x44, 0x01, 0x54]);
  assert.deepEqual(colorAt('viridis', 1), [0xfd, 0xe7, 0x25]);
  assert.deepEqual(colorAt('viridis', 2), colorAt('viridis', 1));
  assert.deepEqual(colorAt('unknown', 0), colorAt('viridis', 0));
});

test('ticks are round numbers inside the range', () => {
  assert.deepEqual(ticks(0, 10, 5), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(ticks(-3.2, 3.2, 4), [-2, 0, 2]);
  assert.deepEqual(ticks(-0.95, 0.95, 4), [-0.5, 0, 0.5]);
});
