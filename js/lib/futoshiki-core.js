// Futoshiki: n×n, jede Ziffer 1..n einmal je Zeile und Spalte. Zeichen < > zwischen Nachbarfeldern
// müssen stimmen. Ein Rätsel ist { n, grid: [Vorgaben], rels: [[a, b]] (Feld a < Feld b), solution }.
import { latinGeo, randomLatin, latinSingles, latinSubsets, popcnt, lowBit, highBit, shuffle, fullMask } from './latin.js';

// Grenzen über die Zeichen: a < b ⇒ a höchstens max(b)-1, b mindestens min(a)+1
function relPass(rels, cand, changed) {
  for (const [a, b] of rels) {
    const maxB = highBit(cand[b]), minA = lowBit(cand[a]);
    const na = cand[a] & ((1 << maxB) - 1), nb = cand[b] & ~((1 << (minA + 1)) - 1);
    if (na !== cand[a] || nb !== cand[b]) { cand[a] = na; cand[b] = nb; changed.v = true; if (!na || !nb) return false; }
  }
  return true;
}

// Stufe 1: Einer + Zeichen · 2: + Paare · 3: + Tripel
function run(p, cand, level) {
  const geo = latinGeo(p.n), done = new Uint8Array(cand.length);
  for (let guard = 0; guard < 1000; guard++) {
    const ch = { v: false };
    if (!latinSingles(geo, cand, done, ch)) return 'bad';
    if (ch.v) continue;
    if (!relPass(p.rels, cand, ch)) return 'bad';
    if (ch.v) continue;
    if (level >= 2 && !latinSubsets(geo, cand, level >= 3 ? 3 : 2, ch)) return 'bad';
    if (ch.v) continue;
    return cand.every(m => popcnt(m) === 1) ? 'solved' : 'stuck';
  }
  return 'stuck';
}
const start = p => p.grid.map(v => (v ? 1 << v : fullMask(p.n)));

export function logicSolve(p, level) { return run(p, start(p), level) === 'solved'; }

export function solve(p, limit = 2, nodeLimit = 20000) {
  let count = 0, nodes = 0, aborted = false;
  const sols = [];
  const rec = cand => {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    const r = run(p, cand, 2);
    if (r === 'bad') return false;
    if (r === 'solved') { count++; sols.push(cand.map(lowBit)); return count >= limit; }
    let best = -1, bc = 99;
    cand.forEach((m, i) => { const c = popcnt(m); if (c > 1 && c < bc) { bc = c; best = i; } });
    let m = cand[best];
    while (m) { const d = lowBit(m); m &= m - 1; const nx = cand.slice(); nx[best] = 1 << d; if (rec(nx)) return true; }
    return false;
  };
  rec(start(p));
  return { count, solution: sols[0] || null, solutions: sols, aborted };
}

export const SIZES = { 4: { label: '4 × 4' }, 5: { label: '5 × 5' }, 6: { label: '6 × 6' }, 7: { label: '7 × 7' } };
export const DIFFS = {
  leicht: { label: 'Leicht', logic: 1, notBy: 0, keepRels: 0.35 },
  mittel: { label: 'Mittel', logic: 2, notBy: 1, keepRels: 0 },
  schwer: { label: 'Schwer', logic: 3, notBy: 2, keepRels: 0 },
};

export function generate(n, diffKey, { maxMs = 4000 } = {}) {
  const cfg = DIFFS[diffKey], geo = latinGeo(n), t0 = Date.now();
  let fallback = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    if (fallback && Date.now() - t0 > maxMs) break;
    const sol = randomLatin(n);
    // alle Zeichen zwischen Nachbarn, keine Vorgaben
    let rels = [];
    for (let i = 0; i < n * n; i++) for (const j of geo.nb[i]) if (j > i) rels.push(sol[i] < sol[j] ? [i, j] : [j, i]);
    const grid = new Array(n * n).fill(0);
    const p = { n, grid, rels };
    // so viele Vorgaben dazu, bis es mit der Stufe lösbar ist
    for (const i of shuffle([...Array(n * n).keys()])) { if (logicSolve(p, cfg.logic)) break; grid[i] = sol[i]; }
    if (!logicSolve(p, cfg.logic)) continue;
    // Zeichen weglassen, solange es lösbar bleibt (bei Leicht einen Teil behalten)
    const minRels = Math.round(rels.length * cfg.keepRels);
    for (const r of shuffle(rels.slice())) {
      if (p.rels.length <= minRels) break;
      const trial = p.rels.filter(x => x !== r);
      if (logicSolve({ n, grid, rels: trial }, cfg.logic)) p.rels = trial;
    }
    // Vorgaben weglassen, solange es lösbar bleibt
    for (const i of shuffle([...Array(n * n).keys()])) {
      if (!grid[i]) continue;
      const v = grid[i]; grid[i] = 0;
      if (!logicSolve(p, cfg.logic)) grid[i] = v;
    }
    const result = { n, grid, rels: p.rels, solution: sol, diff: diffKey, clues: grid.filter(Boolean).length };
    if (!fallback) fallback = { ...result, fallback: true };
    if (cfg.notBy && logicSolve(p, cfg.notBy)) continue;
    return result;
  }
  return fallback;
}
