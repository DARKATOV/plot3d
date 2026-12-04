import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, parse, ParseError } from '../../src/parser.js';

const f = (src, x = 0, y = 0, t = 0) => compile(src)(x, y, t);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ≠ ${b}`);

test('precedence and associativity', () => {
  assert.equal(f('1 + 2 * 3'), 7);
  assert.equal(f('2 ^ 3 ^ 2'), 512);
  assert.equal(f('-2 ^ 2'), -4);
  assert.equal(f('(1 + 2) * 3'), 9);
  assert.equal(f('10 / 2 / 5'), 1);
  assert.equal(f('2^-1'), 0.5);
});

test('variables, r and constants', () => {
  assert.equal(f('x + y', 2, 3), 5);
  assert.equal(f('r', 3, 4), 5);
  near(f('pi'), Math.PI);
  near(f('e'), Math.E);
  assert.equal(f('t', 0, 0, 7), 7);
});

test('implicit multiplication and unicode', () => {
  assert.equal(f('2x', 3), 6);
  assert.equal(f('xy', 2, 5), 10);
  assert.equal(f('(x+1)(y-1)', 1, 3), 4);
  near(f('2pi'), 2 * Math.PI);
  assert.equal(f('x²', 3), 9);
  assert.equal(f('x·y', 2, 4), 8);
  near(f('3sin(x)', Math.PI / 2), 3);
});

test('functions, Spanish aliases and multi-argument calls', () => {
  near(f('sin(x)cos(y)', Math.PI / 2, 0), 1);
  near(f('sen x', Math.PI / 2), 1);
  assert.equal(f('raiz(16)'), 4);
  assert.equal(f('sqrt(x^2+y^2)', 3, 4), 5);
  assert.equal(f('max(1, x, 3)', 7), 7);
  near(f('atan2(y, x)', 1, 1), Math.PI / 4);
  assert.equal(f('mod(-1, 3)'), 2);
  assert.equal(f('ln(e)'), 1);
  assert.equal(f('log(1000)'), 3);
  near(f('sinx', Math.PI / 2), 1);
});

test('out-of-domain values give NaN or Infinity instead of throwing', () => {
  assert.ok(Number.isNaN(f('sqrt(-1)')));
  assert.equal(f('1/x', 0), Infinity);
});

test('reports errors in Spanish with a position', () => {
  assert.throws(() => parse('sin(x'), /Falta cerrar el paréntesis de sin/);
  assert.throws(() => parse('2 +'), /incompleta/);
  assert.throws(() => parse('x $ y'), /símbolo «\$»/);
  assert.throws(() => parse('foo(x)'), /«foo» no es una variable/);
  assert.throws(() => parse('atan2(1)'), /atan2 necesita 2 argumentos/);
  assert.throws(() => parse(''), ParseError);
  try { parse('x + )'); } catch (e) { assert.equal(e.pos, 4); }
});

test('reports which variables are used', () => {
  assert.deepEqual([...compile('sin(x) + t').uses].sort(), ['t', 'x']);
});
