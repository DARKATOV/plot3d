// Safe math expression parser for z = f(x, y). No eval: tokens → AST → closure.
// Grammar (precedence low → high): + -, * / and implicit multiplication, unary -, ^ (right-assoc), calls/atoms.

export const FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log: Math.log10,
  log2: Math.log2, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
  round: Math.round, sign: Math.sign, sec: (v) => 1 / Math.cos(v), csc: (v) => 1 / Math.sin(v), cot: (v) => 1 / Math.tan(v),
  atan2: Math.atan2, min: Math.min, max: Math.max, pow: Math.pow, hypot: Math.hypot, mod: (a, b) => ((a % b) + b) % b,
};
const ARITY = { atan2: 2, pow: 2, mod: 2, min: [1, Infinity], max: [1, Infinity], hypot: [1, Infinity] };
const ALIASES = { sen: 'sin', arcsin: 'asin', arccos: 'acos', arctan: 'atan', raiz: 'sqrt', 'raíz': 'sqrt', tg: 'tan' };
export const CONSTANTS = { pi: Math.PI, 'π': Math.PI, e: Math.E };
export const VARIABLES = ['x', 'y', 'r', 't'];

export class ParseError extends SyntaxError {
  constructor(message, pos) {
    super(message);
    this.pos = pos;
  }
}

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new ParseError(`Número mal escrito en la posición ${i + 1}.`, i);
      tokens.push({ type: 'num', value: Number(m[0]), pos: i });
      i += m[0].length;
      continue;
    }
    if (/[a-zA-Zπáéíóú]/.test(c)) {
      const m = /^[a-zA-Zπáéíóú][a-zA-Z0-9áéíóú]*/.exec(src.slice(i));
      tokens.push(...splitName(m[0], i));
      i += m[0].length;
      continue;
    }
    if ('+-*/^(),'.includes(c)) {
      tokens.push({ type: c, pos: i });
      i++;
      continue;
    }
    if (c === '·' || c === '×') { tokens.push({ type: '*', pos: i }); i++; continue; }
    if (c === '²' || c === '³') { tokens.push({ type: '^', pos: i }, { type: 'num', value: c === '²' ? 2 : 3, pos: i }); i++; continue; }
    throw new ParseError(`No entiendo el símbolo «${c}» (posición ${i + 1}).`, i);
  }
  tokens.push({ type: 'end', pos: src.length });
  return tokens;
}

// "xy" → x·y, "2pi" handled by the number rule; "sinx" → sin x. Known names win, longest first.
function splitName(word, pos) {
  const lower = word.toLowerCase();
  const name = ALIASES[lower] ?? lower;
  if (FUNCTIONS[name] || CONSTANTS[name] !== undefined || VARIABLES.includes(name)) return [{ type: 'name', value: name, pos }];
  const known = [...Object.keys(FUNCTIONS), ...Object.keys(ALIASES), ...Object.keys(CONSTANTS), ...VARIABLES]
    .sort((a, b) => b.length - a.length);
  const out = [];
  let rest = lower;
  let p = pos;
  while (rest) {
    const k = known.find((n) => rest.startsWith(n));
    if (!k) throw new ParseError(`«${word}» no es una variable ni una función conocida. Usa x, y, r (distancia al origen) o funciones como sin, cos, exp, sqrt.`, pos);
    out.push({ type: 'name', value: ALIASES[k] ?? k, pos: p });
    rest = rest.slice(k.length);
    p += k.length;
  }
  return out;
}

export function parse(src) {
  if (!String(src).trim()) throw new ParseError('Escribe una función, por ejemplo sin(x)·cos(y).', 0);
  const tokens = tokenize(String(src));
  let k = 0;
  const peek = () => tokens[k];
  const next = () => tokens[k++];
  const expect = (type, msg) => {
    const t = next();
    if (t.type !== type) throw new ParseError(msg, t.pos);
    return t;
  };
  const startsAtom = (t) => t.type === 'num' || t.type === 'name' || t.type === '(';

  function expr() {
    let left = term();
    while (peek().type === '+' || peek().type === '-') {
      const op = next().type;
      left = { op, a: left, b: term() };
    }
    return left;
  }
  function term() {
    let left = unary();
    for (;;) {
      const t = peek();
      if (t.type === '*' || t.type === '/') {
        next();
        left = { op: t.type, a: left, b: unary() };
      } else if (startsAtom(t)) {
        left = { op: '*', a: left, b: power() }; // implicit multiplication: 2x, x y, (x+1)(y-1)
      } else break;
    }
    return left;
  }
  function unary() {
    if (peek().type === '-') { next(); return { op: 'neg', a: unary() }; }
    if (peek().type === '+') { next(); return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek().type === '^') {
      next();
      return { op: '^', a: base, b: unary() };
    }
    return base;
  }
  function atom() {
    const t = next();
    if (t.type === 'num') return { num: t.value };
    if (t.type === '(') {
      const e = expr();
      expect(')', 'Falta cerrar un paréntesis.');
      return e;
    }
    if (t.type === 'name') {
      if (FUNCTIONS[t.value]) return call(t);
      if (CONSTANTS[t.value] !== undefined) return { num: CONSTANTS[t.value] };
      return { v: t.value };
    }
    if (t.type === 'end') throw new ParseError('La expresión está incompleta.', t.pos);
    throw new ParseError(`Sobra «${t.type}» en la posición ${t.pos + 1}.`, t.pos);
  }
  function call(t) {
    const name = t.value;
    const args = [];
    if (peek().type === '(') {
      next();
      if (peek().type !== ')') {
        args.push(expr());
        while (peek().type === ',') { next(); args.push(expr()); }
      }
      expect(')', `Falta cerrar el paréntesis de ${name}( ).`);
    } else {
      args.push(power()); // sin x, sqrt 2
    }
    const ar = ARITY[name] ?? 1;
    const [lo, hi] = Array.isArray(ar) ? ar : [ar, ar];
    if (args.length < lo || args.length > hi) {
      throw new ParseError(`${name} necesita ${lo === hi ? lo : `al menos ${lo}`} argumento${lo === 1 && hi === 1 ? '' : 's'}.`, t.pos);
    }
    return { fn: name, args };
  }

  const ast = expr();
  if (peek().type !== 'end') throw new ParseError(`Sobra algo en la posición ${peek().pos + 1}.`, peek().pos);
  return ast;
}

/** Compiles to f(x, y, t = 0). `r` is the distance to the origin. */
export function compile(src) {
  const ast = parse(src);
  const uses = new Set();
  const build = (n) => {
    if ('num' in n) return () => n.num;
    if ('v' in n) {
      uses.add(n.v);
      if (n.v === 'x') return (s) => s.x;
      if (n.v === 'y') return (s) => s.y;
      if (n.v === 't') return (s) => s.t;
      return (s) => Math.hypot(s.x, s.y);
    }
    if (n.fn) {
      const f = FUNCTIONS[n.fn];
      const args = n.args.map(build);
      if (args.length === 1) { const [a] = args; return (s) => f(a(s)); }
      if (args.length === 2) { const [a, b] = args; return (s) => f(a(s), b(s)); }
      return (s) => f(...args.map((a) => a(s)));
    }
    const a = build(n.a);
    if (n.op === 'neg') return (s) => -a(s);
    const b = build(n.b);
    switch (n.op) {
      case '+': return (s) => a(s) + b(s);
      case '-': return (s) => a(s) - b(s);
      case '*': return (s) => a(s) * b(s);
      case '/': return (s) => a(s) / b(s);
      default: return (s) => a(s) ** b(s);
    }
  };
  const run = build(ast);
  const scope = { x: 0, y: 0, t: 0 };
  const fn = (x, y, t = 0) => {
    scope.x = x; scope.y = y; scope.t = t;
    return run(scope);
  };
  fn.uses = uses;
  return fn;
}
