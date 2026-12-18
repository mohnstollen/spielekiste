// Killer-Sudoku-Kern: Käfige erzeugen, Löser, logische Bewertung.
// Regeln: normales Sudoku ohne vorgegebene Ziffern. Gestrichelte Käfige geben die Summe ihrer Felder an;
// innerhalb eines Käfigs kommt keine Ziffer doppelt vor.
// Ein Rätsel ist { cages: [{ cells: [Index], sum }], solution: [81 Ziffern] }.
import { ROW, COL, BOX, UNITS, solve as sudokuSolve, popcnt, shuffle } from './sudoku-core.js';

const ALL = 0x3FE;
const PEERS = [...Array(81)].map((_, i) => [...Array(81).keys()].filter(k => k !== i && (ROW[k] === ROW[i] || COL[k] === COL[i] || BOX[k] === BOX[i])));
const NB = [...Array(81)].map((_, i) => [i - 9, i + 9, COL[i] > 0 ? i - 1 : -1, COL[i] < 8 ? i + 1 : -1].filter(k => k >= 0 && k < 81));
const lowBit = m => 31 - Math.clz32(m & -m);

// Alle Ziffernmengen (als Bitmaske) mit size Ziffern und der Summe sum
const COMBOS = new Map();
function combosFor(size, sum) {
  const key = size * 100 + sum;
  if (!COMBOS.has(key)) {
    const out = [];
    const rec = (d, left, s, m) => {
      if (left === 0) { if (s === sum) out.push(m); return; }
      for (let x = d; x <= 9; x++) { if (s + x > sum) break; rec(x + 1, left - 1, s + x, m | (1 << x)); }
    };
    rec(1, size, 0, 0);
    COMBOS.set(key, out);
  }
  return COMBOS.get(key);
}

// Passt eine Ziffernmenge auf die Felder (jede Ziffer in ein eigenes Feld)?
function fits(masks, set) {
  const owner = new Map();
  const tryCell = (k, seen) => {
    let m = masks[k] & set;
    while (m) {
      const d = lowBit(m); m &= m - 1;
      if (seen.has(d)) continue;
      seen.add(d);
      const o = owner.get(d);
      if (o === undefined || tryCell(o, seen)) { owner.set(d, k); return true; }
    }
    return false;
  };
  for (let k = 0; k < masks.length; k++) if (!tryCell(k, new Set())) return false;
  return true;
}

// Käfig-Logik: nur Kandidaten, die in einer passenden Kombination vorkommen.
// strict = Kombinationen müssen sich wirklich auf die Felder verteilen lassen (Paarung).
// Gibt { ok, changed, must } zurück; must = Ziffern, die in jeder möglichen Kombination stecken.
function cagePass(cage, cand, strict) {
  const masks = cage.cells.map(i => cand[i]);
  let uni = 0, must = ALL, n = 0;
  for (const set of cage.combos) {
    if (!masks.every(m => m & set)) continue;
    if (strict && !fits(masks, set)) continue;
    uni |= set; must &= set; n++;
  }
  if (!n) return { ok: false };
  let changed = false;
  for (const i of cage.cells) if (cand[i] & ~uni) { cand[i] &= uni; changed = true; if (!cand[i]) return { ok: false }; }
  return { ok: true, changed, must };
}

function buildCages(p) {
  const cageOf = new Array(81);
  const cages = p.cages.map((c, k) => {
    c.cells.forEach(i => { cageOf[i] = k; });
    return { cells: c.cells, sum: c.sum, combos: combosFor(c.cells.length, c.sum) };
  });
  return { cages, cageOf };
}

// „45er-Regel“: In jeder Zeile, Spalte und jedem Block ist die Summe 45. Die Felder einer Einheit,
// deren Käfige über die Einheit hinausragen, bilden einen gedachten Käfig mit bekannter Summe.
function innieCages(cages, cageOf) {
  const out = [];
  for (const u of UNITS) {
    const inside = new Set(u);
    let known = 0;
    const rest = [];
    const seen = new Set();
    for (const i of u) {
      const k = cageOf[i];
      if (seen.has(k)) continue;
      seen.add(k);
      if (cages[k].cells.every(x => inside.has(x))) known += cages[k].sum;
      else rest.push(...cages[k].cells.filter(x => inside.has(x)));
    }
    if (rest.length && rest.length <= 4) out.push({ cells: rest, sum: 45 - known, combos: combosFor(rest.length, 45 - known) });
  }
  return out;
}

// Logik-Schritte auf einem Kandidatenstand (wird verändert). Rückgabe: 'solved', 'stuck' oder 'bad' (Widerspruch).
// Stufe 1: Einer (nackt, versteckt) + Käfigsummen
// 2: + Paarungsprüfung der Käfige, Ziffern, die im Käfig sicher sind, Block-/Linien-Interaktion, nackte Paare
// 3: + 45er-Regel (gedachte Käfige aus Zeilen, Spalten, Blöcken), Tripel
function run(ctx, cand, level, done) {
  const { cages, cageOf } = ctx, all = level >= 3 ? ctx.withInnies : cages;
  const elim = (i, m) => { if (cand[i] & m) { cand[i] &= ~m; return true; } return false; };
  for (let guard = 0; guard < 3000; guard++) {
    // nackte Einer weitergeben
    let progress = false;
    for (let i = 0; i < 81; i++) {
      if (done[i] || popcnt(cand[i]) !== 1) continue;
      done[i] = 1; progress = true;
      const b = cand[i];
      for (const q of PEERS[i]) if (cand[q] & b) { cand[q] &= ~b; if (!cand[q]) return 'bad'; }
      for (const x of cages[cageOf[i]].cells) if (x !== i && cand[x] & b) { cand[x] &= ~b; if (!cand[x]) return 'bad'; }
    }
    if (progress) continue;
    if (done.every(Boolean)) return 'solved';
    // versteckte Einer
    for (const u of UNITS) for (let d = 1; d <= 9; d++) {
      const b = 1 << d; let w = -1, n = 0;
      for (const i of u) if (cand[i] & b) { w = i; n++; }
      if (!n) return 'bad';
      if (n === 1 && cand[w] !== b) { cand[w] = b; progress = true; }
    }
    if (progress) continue;
    let ch = false;
    for (const c of all) {
      const r = cagePass(c, cand, level >= 2);
      if (!r.ok) return 'bad';
      ch = r.changed || ch;
      if (level >= 2 && r.must) {
        // sichere Ziffern eines Käfigs: raus aus jeder Einheit, die den ganzen Käfig enthält
        for (const u of c.units) for (const i of u) if (!c.cells.includes(i)) ch = elim(i, r.must) || ch;
        if (ch && cand.some(m => !m)) return 'bad';
      }
    }
    if (ch) continue;
    if (level < 2) return 'stuck';
    // Block-/Linien-Interaktion
    for (let d = 1; d <= 9; d++) {
      const b = 1 << d;
      for (const u of UNITS) {
        const cells = u.filter(i => !done[i] && cand[i] & b);
        if (cells.length < 2) continue;
        for (const v of UNITS) if (v !== u && cells.every(i => v.includes(i))) for (const i of v) if (!u.includes(i)) ch = elim(i, b) || ch;
      }
    }
    if (ch) { if (cand.some(m => !m)) return 'bad'; continue; }
    // nackte Paare (Stufe 2) und Tripel (Stufe 3)
    for (let n = 2; n <= (level >= 3 ? 3 : 2) && !ch; n++) for (const u of UNITS) {
      const em = u.filter(i => !done[i] && popcnt(cand[i]) <= n);
      const pick = (s, chosen, m) => {
        if (popcnt(m) > n) return;
        if (chosen.length === n) {
          if (popcnt(m) === n) for (const i of u) if (!chosen.includes(i)) ch = elim(i, m) || ch;
          return;
        }
        for (let k = s; k < em.length; k++) pick(k + 1, [...chosen, em[k]], m | cand[em[k]]);
      };
      pick(0, [], 0);
    }
    if (ch) { if (cand.some(m => !m)) return 'bad'; continue; }
    return 'stuck';
  }
  return 'stuck';
}

function context(p) {
  const { cages, cageOf } = buildCages(p);
  const withInnies = cages.concat(innieCages(cages, cageOf));
  for (const c of withInnies) c.units = UNITS.filter(u => c.cells.every(i => u.includes(i)));
  return { cages, cageOf, withInnies };
}

function logicRun(p, level) {
  const cand = new Array(81).fill(ALL), done = new Uint8Array(81);
  const r = run(context(p), cand, level, done);
  return { solved: r === 'solved', cand };
}
// Logisch lösbar mit dieser Stufe (ohne Ausprobieren)?
export function logicSolve(p, level) { return logicRun(p, level).solved; }

// Zählt Lösungen bis limit: Rücksetzverfahren, an jedem Knoten alle Logik-Schritte
export function solve(p, limit = 2, nodeLimit = 1500) {
  const ctx = context(p);
  let count = 0, nodes = 0, aborted = false;
  const solutions = [];
  const rec = (cand, done) => {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    const r = run(ctx, cand, 3, done);
    if (r === 'bad') return false;
    if (r === 'solved') { count++; solutions.push(cand.map(lowBit)); return count >= limit; }
    let best = -1, bc = 99;
    for (let i = 0; i < 81; i++) { const c = popcnt(cand[i]); if (c > 1 && c < bc) { bc = c; best = i; } }
    let m = cand[best];
    while (m) {
      const d = lowBit(m); m &= m - 1;
      const next = cand.slice(); next[best] = 1 << d;
      if (rec(next, done.slice())) return true;
    }
    return false;
  };
  rec(new Array(81).fill(ALL), new Uint8Array(81));
  return { count, solution: solutions[0] || null, solutions, aborted };
}

// ---------- Erzeugen ----------
// Zufällige Käfige: wachsen von einem Startfeld, keine Ziffer doppelt, Größe nach Verteilung
function randomCages(sol, sizes) {
  const cageOf = new Array(81).fill(-1), cages = [];
  const pickSize = () => sizes[Math.floor(Math.random() * sizes.length)];
  for (const start of shuffle([...Array(81).keys()])) {
    if (cageOf[start] >= 0) continue;
    const want = pickSize(), cells = [start];
    let digits = 1 << sol[start];
    cageOf[start] = cages.length;
    while (cells.length < want) {
      const opts = [];
      for (const c of cells) for (const q of NB[c]) if (cageOf[q] < 0 && !(digits & (1 << sol[q]))) opts.push(q);
      if (!opts.length) break;
      const q = opts[Math.floor(Math.random() * opts.length)];
      cells.push(q); cageOf[q] = cages.length; digits |= 1 << sol[q];
    }
    cages.push(cells);
  }
  return mergeSingles(cages, cageOf, sol);
}

// Einzelfelder möglichst an einen Nachbarkäfig hängen (sie verraten sonst eine Ziffer)
function mergeSingles(cages, cageOf, sol, keep = 0) {
  let singles = cages.map((c, k) => (c.length === 1 ? k : -1)).filter(k => k >= 0);
  shuffle(singles);
  singles = singles.slice(keep);
  for (const k of singles) {
    const i = cages[k][0];
    if (cages[k].length !== 1) continue;
    const opts = NB[i].map(q => cageOf[q]).filter(t => t !== k && cages[t].length < 5 && !cages[t].some(x => sol[x] === sol[i]));
    if (!opts.length) continue;
    const t = opts[Math.floor(Math.random() * opts.length)];
    cages[t].push(i); cageOf[i] = t; cages[k] = [];
  }
  return cages.filter(c => c.length);
}

const toPuzzle = (cells, sol) => ({ cages: cells.map(c => ({ cells: c.slice().sort((a, b) => a - b), sum: c.reduce((s, i) => s + sol[i], 0) })), solution: sol });

// Käfig an einem Feld aufteilen (macht das Rätsel eindeutiger bzw. leichter)
function splitAt(cells, i) {
  const k = cells.findIndex(c => c.includes(i));
  const c = cells[k];
  if (c.length === 1) return false;
  // Feld i mit einem zusammenhängenden Teil abspalten: Breitensuche ab i über die halbe Käfiggröße
  const part = [i], want = Math.max(1, Math.floor(c.length / 2));
  while (part.length < want) {
    const nx = c.filter(x => !part.includes(x) && part.some(y => NB[y].includes(x)));
    if (!nx.length) break;
    part.push(nx[Math.floor(Math.random() * nx.length)]);
  }
  const rest = c.filter(x => !part.includes(x));
  // Rest muss zusammenhängen, sonst in Teile zerlegen
  const pieces = [];
  const left = new Set(rest);
  while (left.size) {
    const s = left.values().next().value, piece = [s]; left.delete(s);
    for (let q = 0; q < piece.length; q++) for (const nb of NB[piece[q]]) if (left.has(nb)) { left.delete(nb); piece.push(nb); }
    pieces.push(piece);
  }
  cells.splice(k, 1, part, ...pieces);
  return true;
}

// Zwei benachbarte Käfige zusammenlegen, wenn keine Ziffer doppelt wäre
function tryMerge(cells, sol, maxSize) {
  const cageOf = new Array(81);
  cells.forEach((c, k) => c.forEach(i => { cageOf[i] = k; }));
  const pairs = [];
  for (let i = 0; i < 81; i++) for (const q of NB[i]) if (q > i && cageOf[q] !== cageOf[i]) pairs.push([cageOf[i], cageOf[q]]);
  // zuerst Einzelfelder unterbringen (sie verraten sonst eine Ziffer)
  const ones = shuffle(pairs.filter(([a, b]) => cells[a].length === 1 || cells[b].length === 1));
  for (const [a, b] of ones.concat(shuffle(pairs))) {
    if (cells[a].length + cells[b].length > maxSize) continue;
    const da = new Set(cells[a].map(i => sol[i]));
    if (cells[b].some(i => da.has(sol[i]))) continue;
    return [a, b];
  }
  return null;
}

export const DIFFS = {
  leicht: { label: 'Leicht', logic: 1, notBy: 0, sizes: [2, 2, 2, 3, 3], maxSize: 3, merges: 12 },
  mittel: { label: 'Mittel', logic: 2, notBy: 1, sizes: [2, 2, 3, 3, 4], maxSize: 4, merges: 10 },
  schwer: { label: 'Schwer', logic: 3, notBy: 2, sizes: [2, 3, 3, 4, 4, 5], maxSize: 5, merges: 30 },
  extrem: { label: 'Extrem', logic: 0, notBy: 3, sizes: [3, 3, 4, 4, 5, 5], maxSize: 6, merges: 30 },
};

// Liefert { cages, solution, diff } (bei Zeitnot den besten Versuch mit fallback: true)
export function generate(diffKey, { maxMs = 6000 } = {}) {
  const cfg = DIFFS[diffKey], t0 = Date.now();
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (fallback && Date.now() - t0 > maxMs) break;
    const sol = sudokuSolve(new Array(81).fill(0), 1, true).solution;
    const cells = randomCages(sol, cfg.sizes);
    // 1. eindeutig machen: an einem Feld teilen, in dem sich zwei Lösungen unterscheiden
    let ok = false;
    for (let k = 0; k < 40; k++) {
      const r = solve(toPuzzle(cells, sol), 2);
      if (r.count === 1 && !r.aborted) { ok = true; break; }
      if (r.aborted || !r.count) break;
      const alt = r.solutions.find(x => x.join() !== sol.join());
      const diffCell = shuffle([...Array(81).keys()]).find(i => alt[i] !== sol[i]);
      if (diffCell === undefined || !splitAt(cells, diffCell)) break;
    }
    if (!ok) continue;
    // 2. mit der Stufe lösbar machen: am ersten offenen Feld teilen
    if (cfg.logic) {
      let solvable = logicSolve(toPuzzle(cells, sol), cfg.logic);
      for (let k = 0; k < 60 && !solvable; k++) {
        const i = stuckCell(toPuzzle(cells, sol), cfg.logic);
        if (i < 0 || !splitAt(cells, i)) break;
        solvable = logicSolve(toPuzzle(cells, sol), cfg.logic);
      }
      if (!solvable) continue;
    }
    // 3. schwerer machen: Käfige zusammenlegen, solange es eindeutig (bzw. mit der Stufe lösbar) bleibt
    for (let k = 0, fails = 0; k < cfg.merges && fails < 12; k++) {
      const m = tryMerge(cells, sol, cfg.maxSize);
      if (!m) break;
      const trial = cells.filter((_, x) => x !== m[0] && x !== m[1]).concat([cells[m[0]].concat(cells[m[1]])]);
      const p = toPuzzle(trial, sol);
      let good;
      if (cfg.logic) good = logicSolve(p, cfg.logic);
      else { const r = solve(p, 2); good = r.count === 1 && !r.aborted; }
      if (good) { cells.length = 0; cells.push(...trial); } else fails++;
    }
    const p = { ...toPuzzle(cells, sol), diff: diffKey };
    if (!fallback) fallback = { ...p, fallback: true };
    if (cfg.notBy && logicSolve(p, cfg.notBy)) continue;   // zu leicht
    return p;
  }
  return fallback;
}

// Ein Feld, an dem der logische Löser hängen bleibt und dessen Käfig sich teilen lässt
function stuckCell(p, level) {
  const r = logicRun(p, level);
  const sizes = new Array(81);
  p.cages.forEach(c => c.cells.forEach(i => { sizes[i] = c.cells.length; }));
  return shuffle([...Array(81).keys()]).find(i => popcnt(r.cand[i]) > 1 && sizes[i] > 1) ?? -1;
}
