// Rechenquadrat (Rechen-Käfig-Rätsel): n×n, jede Ziffer 1..n einmal je Zeile und Spalte.
// Dick umrandete Käfige geben Ergebnis und Rechenart an (+ − × :). − und : nur bei zwei Feldern,
// dort in beliebiger Reihenfolge (größere Zahl zuerst). Einzelfelder geben die Ziffer direkt vor.
// Ein Rätsel ist { n, cages: [{ cells, op, value }], solution }.
import { latinGeo, randomLatin, latinSingles, latinSubsets, popcnt, lowBit, shuffle, fullMask } from './latin.js';

export const OPS = { '+': '+', '-': '−', '*': '×', '/': ':', '=': '' };

function check(op, value, vals) {
  switch (op) {
    case '+': return vals.reduce((a, b) => a + b, 0) === value;
    case '*': return vals.reduce((a, b) => a * b, 1) === value;
    case '-': return Math.abs(vals[0] - vals[1]) === value;
    case '/': return Math.max(...vals) / Math.min(...vals) === value;
    default: return vals[0] === value;
  }
}

// Alle Belegungen eines Käfigs, die Rechnung und Zeilen/Spalten-Regel im Käfig erfüllen
function tuplesFor(n, cage) {
  const cells = cage.cells, out = [], vals = [];
  const rec = k => {
    if (k === cells.length) { if (check(cage.op, cage.value, vals)) out.push(vals.slice()); return; }
    for (let d = 1; d <= n; d++) {
      const r = Math.floor(cells[k] / n), c = cells[k] % n;
      let ok = true;
      for (let j = 0; j < k && ok; j++) if (vals[j] === d && (Math.floor(cells[j] / n) === r || cells[j] % n === c)) ok = false;
      if (!ok) continue;
      vals[k] = d; rec(k + 1);
    }
  };
  rec(0);
  return out;
}

function context(p) {
  const n = p.n;
  const cages = p.cages.map(c => {
    const tuples = tuplesFor(n, c);
    // Einheiten, die mehrere Felder des Käfigs enthalten (für „Ziffer sicher in dieser Zeile“)
    const lines = [];
    for (let k = 0; k < n; k++) {
      const row = c.cells.filter(i => Math.floor(i / n) === k), col = c.cells.filter(i => i % n === k);
      if (row.length) lines.push({ unit: 2 * k, cells: row });
      if (col.length) lines.push({ unit: 2 * k + 1, cells: col });
    }
    return { cells: c.cells, tuples, lines };
  });
  return { n, geo: latinGeo(n), cages };
}

// Käfig-Logik: nur Kandidaten aus passenden Belegungen. Stufe 2: Ziffern, die in jeder Belegung in
// derselben Zeile/Spalte des Käfigs liegen, fallen im Rest dieser Zeile/Spalte weg.
function cagePass(ctx, cand, level, changed) {
  for (const c of ctx.cages) {
    const live = c.tuples.filter(t => t.every((d, k) => cand[c.cells[k]] & (1 << d)));
    if (!live.length) return false;
    c.cells.forEach((i, k) => {
      let m = 0; for (const t of live) m |= 1 << t[k];
      if (cand[i] & ~m) { cand[i] &= m; changed.v = true; }
    });
    if (level >= 2) for (const ln of c.lines) {
      const idx = ln.cells.map(i => c.cells.indexOf(i));
      let must = fullMask(ctx.n);
      for (const t of live) { let m = 0; for (const k of idx) m |= 1 << t[k]; must &= m; }
      if (!must) continue;
      for (const i of ctx.geo.units[ln.unit]) if (!ln.cells.includes(i) && cand[i] & must) { cand[i] &= ~must; changed.v = true; if (!cand[i]) return false; }
    }
  }
  return true;
}

// Stufe 1: Einer + Käfigrechnung · 2: + sichere Ziffern je Zeile/Spalte, Paare · 3: + Tripel
function run(ctx, cand, level) {
  const done = new Uint8Array(cand.length);
  for (let guard = 0; guard < 2000; guard++) {
    const ch = { v: false };
    if (!latinSingles(ctx.geo, cand, done, ch)) return 'bad';
    if (ch.v) continue;
    if (!cagePass(ctx, cand, level, ch)) return 'bad';
    if (ch.v) continue;
    if (level >= 2 && !latinSubsets(ctx.geo, cand, level >= 3 ? 3 : 2, ch)) return 'bad';
    if (ch.v) continue;
    return cand.every(m => popcnt(m) === 1) ? 'solved' : 'stuck';
  }
  return 'stuck';
}

export function logicSolve(p, level) { return run(context(p), new Array(p.n * p.n).fill(fullMask(p.n)), level) === 'solved'; }

export function solve(p, limit = 2, nodeLimit = 20000) {
  const ctx = context(p);
  let count = 0, nodes = 0, aborted = false;
  const sols = [];
  const rec = cand => {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    const r = run(ctx, cand, 3);
    if (r === 'bad') return false;
    if (r === 'solved') { count++; sols.push(cand.map(lowBit)); return count >= limit; }
    let best = -1, bc = 99;
    cand.forEach((m, i) => { const c = popcnt(m); if (c > 1 && c < bc) { bc = c; best = i; } });
    let m = cand[best];
    while (m) { const d = lowBit(m); m &= m - 1; const nx = cand.slice(); nx[best] = 1 << d; if (rec(nx)) return true; }
    return false;
  };
  rec(new Array(p.n * p.n).fill(fullMask(p.n)));
  return { count, solution: sols[0] || null, solutions: sols, aborted };
}

// ---------- Erzeugen ----------
// Rechenart passend zu den Ziffern wählen
function opFor(vals, opsAllowed) {
  if (vals.length === 1) return { op: '=', value: vals[0] };
  const opts = [];
  if (vals.length === 2) {
    const [a, b] = [Math.max(...vals), Math.min(...vals)];
    if (opsAllowed.includes('/') && a % b === 0) opts.push({ op: '/', value: a / b }, { op: '/', value: a / b });
    if (opsAllowed.includes('-')) opts.push({ op: '-', value: a - b });
  }
  if (opsAllowed.includes('*')) opts.push({ op: '*', value: vals.reduce((x, y) => x * y, 1) });
  opts.push({ op: '+', value: vals.reduce((x, y) => x + y, 0) });
  return opts[Math.floor(Math.random() * opts.length)];
}

function randomCells(n, sizes) {
  const geo = latinGeo(n), owner = new Array(n * n).fill(-1), cages = [];
  for (const s of shuffle([...Array(n * n).keys()])) {
    if (owner[s] >= 0) continue;
    const want = sizes[Math.floor(Math.random() * sizes.length)], cells = [s];
    owner[s] = cages.length;
    while (cells.length < want) {
      const opts = [];
      for (const c of cells) for (const q of geo.nb[c]) if (owner[q] < 0) opts.push(q);
      if (!opts.length) break;
      const q = opts[Math.floor(Math.random() * opts.length)];
      cells.push(q); owner[q] = cages.length;
    }
    cages.push(cells);
  }
  return cages;
}

function splitAt(n, cells, i) {
  const geo = latinGeo(n), k = cells.findIndex(c => c.includes(i)), c = cells[k];
  if (c.length === 1) return false;
  const rest = c.filter(x => x !== i), pieces = [], left = new Set(rest);
  while (left.size) {
    const s = left.values().next().value, piece = [s]; left.delete(s);
    for (let q = 0; q < piece.length; q++) for (const nb of geo.nb[piece[q]]) if (left.has(nb)) { left.delete(nb); piece.push(nb); }
    pieces.push(piece);
  }
  // Feld i an das kleinste angrenzende Teilstück hängen, sonst allein lassen
  const adj = pieces.filter(pc => pc.some(x => geo.nb[i].includes(x))).sort((a, b) => a.length - b.length);
  if (pieces.length > 1 && adj.length) adj[0].push(i); else pieces.push([i]);
  cells.splice(k, 1, ...pieces);
  return true;
}

export const SIZES = { 4: { label: '4 × 4' }, 5: { label: '5 × 5' }, 6: { label: '6 × 6' }, 7: { label: '7 × 7' } };
export const DIFFS = {
  leicht: { label: 'Leicht', logic: 1, notBy: 0, sizes: [1, 2, 2, 2, 3], ops: ['+', '-'], merges: 6, maxSize: 3 },
  mittel: { label: 'Mittel', logic: 2, notBy: 1, sizes: [2, 2, 3, 3], ops: ['+', '-', '*', '/'], merges: 8, maxSize: 4 },
  schwer: { label: 'Schwer', logic: 3, notBy: 2, sizes: [2, 3, 3, 4], ops: ['+', '-', '*', '/'], merges: 20, maxSize: 5 },
};

const toPuzzle = (n, cells, sol, opsMap) => ({ n, cages: cells.map(c => { const key = c.slice().sort((a, b) => a - b).join(); return { cells: c.slice().sort((a, b) => a - b), ...opsMap.get(key) }; }), solution: sol });

export function generate(n, diffKey, { maxMs = 4000 } = {}) {
  const cfg = DIFFS[diffKey], t0 = Date.now();
  let fallback = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (fallback && Date.now() - t0 > maxMs) break;
    const sol = randomLatin(n), cells = randomCells(n, cfg.sizes), opsMap = new Map();
    const opOf = c => { const key = c.slice().sort((a, b) => a - b).join(); if (!opsMap.has(key)) opsMap.set(key, opFor(c.map(i => sol[i]), cfg.ops)); return opsMap.get(key); };
    const puzzle = () => { cells.forEach(opOf); return toPuzzle(n, cells, sol, opsMap); };
    // mit der Stufe lösbar machen: Käfige an offenen Feldern teilen
    let ok = false;
    for (let k = 0; k < 40; k++) {
      const p = puzzle();
      if (logicSolve(p, cfg.logic)) { ok = true; break; }
      const ctx = context(p), cand = new Array(n * n).fill(fullMask(n));
      run(ctx, cand, cfg.logic);
      const open = shuffle(cand.map((m, i) => (popcnt(m) > 1 ? i : -1)).filter(i => i >= 0 && cells.find(c => c.includes(i)).length > 1));
      if (!open.length || !splitAt(n, cells, open[0])) break;
    }
    if (!ok) continue;
    // schwerer machen: benachbarte Käfige zusammenlegen, solange die Stufe reicht (Einzelfelder zuerst)
    const geo = latinGeo(n);
    for (let k = 0, fails = 0; k < cfg.merges && fails < 15; k++) {
      const owner = new Array(n * n);
      cells.forEach((c, x) => c.forEach(i => { owner[i] = x; }));
      const pairs = [];
      for (let i = 0; i < n * n; i++) for (const q of geo.nb[i]) if (q > i && owner[q] !== owner[i] && cells[owner[i]].length + cells[owner[q]].length <= cfg.maxSize) pairs.push([owner[i], owner[q]]);
      if (!pairs.length) break;
      const ones = pairs.filter(([a, b]) => cells[a].length === 1 || cells[b].length === 1);
      const [a, b] = (ones.length ? shuffle(ones) : shuffle(pairs))[0];
      const merged = cells[a].concat(cells[b]);
      const trial = cells.filter((_, x) => x !== a && x !== b).concat([merged]);
      const saved = cells.slice();
      cells.length = 0; cells.push(...trial);
      opsMap.delete(merged.slice().sort((x, y) => x - y).join());
      if (logicSolve(puzzle(), cfg.logic)) fails = 0; else { cells.length = 0; cells.push(...saved); fails++; }
    }
    const p = { ...puzzle(), diff: diffKey };
    p.cages = p.cages.map(c => ({ cells: c.cells, op: c.op, value: c.value }));
    if (!fallback) fallback = { ...p, fallback: true };
    if (cfg.notBy && logicSolve(p, cfg.notBy)) continue;
    return p;
  }
  return fallback;
}
