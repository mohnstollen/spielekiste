// Samurai-Sudoku-Kern: fünf verschränkte 9×9-Sudokus auf einem 21×21-Feld.
// Das mittlere Sudoku teilt je einen 3×3-Block mit den vier Eck-Sudokus.
// Zellen werden fortlaufend nummeriert (0..368); POS[k] = [Zeile, Spalte] im 21×21-Feld.
import { solve as sudokuSolve, shuffle, popcnt } from './sudoku-core.js';

export const SIZE = 21;
export const OFFSETS = [[0, 0], [0, 12], [6, 6], [12, 0], [12, 12]];   // oben links, oben rechts, Mitte, unten links, unten rechts
const ALL = 0x3FE;

export const ID = new Array(SIZE * SIZE).fill(-1);   // Feld im 21×21-Raster → Zellnummer
export const POS = [];
for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
  if (OFFSETS.some(([r0, c0]) => r >= r0 && r < r0 + 9 && c >= c0 && c < c0 + 9)) { ID[r * SIZE + c] = POS.length; POS.push([r, c]); }
}
export const N = POS.length;   // 369
const at = (r, c) => ID[r * SIZE + c];

// Zellen eines Teil-Sudokus in dessen 9×9-Reihenfolge
export const SUB = OFFSETS.map(([r0, c0]) => [...Array(81).keys()].map(i => at(r0 + Math.floor(i / 9), c0 + i % 9)));

// Einheiten: Zeilen, Spalten, Blöcke jedes Teil-Sudokus (gemeinsame Blöcke nur einmal)
export const UNITS = [];
{
  const seen = new Set();
  for (const cells of SUB) {
    for (let k = 0; k < 9; k++) {
      const row = [], col = [], box = [];
      for (let t = 0; t < 9; t++) {
        row.push(cells[k * 9 + t]); col.push(cells[t * 9 + k]);
        box.push(cells[(Math.floor(k / 3) * 3 + Math.floor(t / 3)) * 9 + (k % 3) * 3 + t % 3]);
      }
      for (const u of [row, col, box]) { const key = u.slice().sort((a, b) => a - b).join(); if (!seen.has(key)) { seen.add(key); UNITS.push(u); } }
    }
  }
}
const CU = [...Array(N)].map(() => []);
UNITS.forEach((u, k) => u.forEach(i => CU[i].push(k)));
const PEERS = [...Array(N)].map((_, i) => [...new Set(CU[i].flatMap(k => UNITS[k]))].filter(p => p !== i));
const SYM = POS.map(([r, c]) => at(SIZE - 1 - r, SIZE - 1 - c));   // Punktspiegelung

// Rücksetz-Löser: zählt Lösungen bis limit
export function solve(g0, limit = 2, nodeLimit = 300000) {
  const g = g0.slice(), M = new Array(UNITS.length).fill(0);
  for (let i = 0; i < N; i++) if (g[i]) {
    const v = 1 << g[i];
    for (const k of CU[i]) { if (M[k] & v) return { count: 0, solution: null }; M[k] |= v; }
  }
  let count = 0, solution = null, nodes = 0, aborted = false;
  function rec() {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    let best = -1, bestMask = 0, bestCnt = 10;
    for (let i = 0; i < N; i++) if (!g[i]) {
      let used = 0; for (const k of CU[i]) used |= M[k];
      const m = ~used & ALL, n = popcnt(m);
      if (n < bestCnt) { best = i; bestMask = m; bestCnt = n; if (n <= 1) break; }
    }
    if (best < 0) { count++; if (!solution) solution = g.slice(); return count >= limit; }
    if (!bestCnt) return false;
    for (let d = 1; d <= 9; d++) {
      const v = 1 << d;
      if (!(bestMask & v)) continue;
      g[best] = d; for (const k of CU[best]) M[k] |= v;
      if (rec()) return true;
      g[best] = 0; for (const k of CU[best]) M[k] &= ~v;
    }
    return false;
  }
  rec();
  return { count, solution, aborted };
}

// Logischer Löser – Stufe 1: nackte Einer · 2: + versteckte Einer
// 3: + Block-/Linien-Interaktion, nackte und versteckte Paare · 4: + Tripel
function combos(arr, n, start = 0, cur = [], out = []) { if (cur.length === n) { out.push(cur.slice()); return out; } for (let i = start; i < arr.length; i++) { cur.push(arr[i]); combos(arr, n, i + 1, cur, out); cur.pop(); } return out; }
export function logicSolve(g0, level) {
  const g = g0.slice(), cand = new Array(N).fill(0);
  for (let i = 0; i < N; i++) if (!g[i]) { let used = 0; for (const p of PEERS[i]) if (g[p]) used |= 1 << g[p]; cand[i] = ~used & ALL; }
  const place = (i, d) => { g[i] = d; cand[i] = 0; for (const p of PEERS[i]) cand[p] &= ~(1 << d); };
  const elim = (i, m) => { if (cand[i] & m) { cand[i] &= ~m; return true; } return false; };
  for (;;) {
    let empty = 0;
    for (let i = 0; i < N; i++) if (!g[i]) { if (!cand[i]) return false; empty++; }
    if (!empty) return true;
    let placed = false;
    for (let i = 0; i < N; i++) if (!g[i] && popcnt(cand[i]) === 1) { place(i, Math.log2(cand[i])); placed = true; }
    if (placed) continue;
    if (level < 2) return false;
    for (const u of UNITS) for (let d = 1; d <= 9; d++) {
      let w = -1, n = 0;
      for (const i of u) if (!g[i] && cand[i] & (1 << d)) { w = i; n++; }
      if (n === 1) { place(w, d); placed = true; }
    }
    if (placed) continue;
    if (level < 3) return false;
    let ch = false;
    for (let d = 1; d <= 9; d++) {
      const b = 1 << d;
      for (let ui = 0; ui < UNITS.length; ui++) {
        const u = UNITS[ui], cells = u.filter(i => cand[i] & b);
        if (cells.length < 2) continue;
        for (const k of CU[cells[0]]) {
          if (k === ui || !cells.every(i => CU[i].includes(k))) continue;
          for (const i of UNITS[k]) if (!u.includes(i)) ch = elim(i, b) || ch;
        }
      }
    }
    if (ch) continue;
    for (let n = 2; n <= (level >= 4 ? 3 : 2) && !ch; n++) for (const u of UNITS) {
      const em = u.filter(i => !g[i]); if (em.length <= n) continue;
      for (const c of combos(em.filter(i => popcnt(cand[i]) <= n), n)) {
        let m = 0; for (const i of c) m |= cand[i];
        if (popcnt(m) === n) for (const i of em) if (!c.includes(i)) ch = elim(i, m) || ch;
      }
      const ds = []; for (let d = 1; d <= 9; d++) if (em.some(i => cand[i] & (1 << d))) ds.push(d);
      for (const c of combos(ds, n)) {
        let m = 0; for (const d of c) m |= 1 << d;
        const cells = em.filter(i => cand[i] & m);
        if (cells.length === n) for (const i of cells) ch = elim(i, ~m & ALL) || ch;
      }
    }
    if (ch) continue;
    return false;
  }
}

// logic = beim Entfernen muss es mit dieser Stufe lösbar bleiben · notBy = darf damit nicht lösbar sein
// target = so viele Vorgaben bleiben mindestens stehen
export const DIFFS = {
  leicht:  { label: 'Leicht',      logic: 1, notBy: 0, target: 180 },
  mittel:  { label: 'Mittel',      logic: 2, notBy: 1, target: 145 },
  schwer:  { label: 'Schwer',      logic: 3, notBy: 2, target: 130 },
  experte: { label: 'Sehr schwer', logic: 4, notBy: 2, target: 0 },   // so wenige Vorgaben wie möglich
};

// Volle Lösung: erst die Mitte, dann jede Ecke passend zu ihrem gemeinsamen Block
function fullSolution() {
  const g = new Array(N).fill(0);
  const mid = sudokuSolve(new Array(81).fill(0), 1, true).solution;
  SUB[2].forEach((id, i) => { g[id] = mid[i]; });
  for (const s of [0, 1, 3, 4]) {
    const given = SUB[s].map(id => g[id]);
    const sol = sudokuSolve(given, 1, true).solution;
    SUB[s].forEach((id, i) => { g[id] = sol[i]; });
  }
  return g;
}

// Liefert { puzzle, solution, clues, diff } (fallback: true, wenn die Stufe nicht genau getroffen wurde)
export function generate(diffKey, { maxMs = 15000 } = {}) {
  const cfg = DIFFS[diffKey], t0 = Date.now();
  let fallback = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (fallback && Date.now() - t0 > maxMs) break;
    const sol = fullSolution(), puz = sol.slice();
    let clues = N;
    for (const i of shuffle([...Array(N).keys()].filter(i => i <= SYM[i]))) {
      if (clues <= cfg.target) break;
      const j = SYM[i], a = puz[i], b = puz[j];
      puz[i] = 0; puz[j] = 0;
      // logisch lösbar ⇒ eindeutig
      if (logicSolve(puz, cfg.logic)) clues -= i === j ? 1 : 2;
      else { puz[i] = a; puz[j] = b; }
    }
    const result = { puzzle: puz, solution: sol, clues, diff: diffKey };
    if (!fallback) fallback = { ...result, fallback: true };
    if (cfg.notBy && logicSolve(puz, cfg.notBy)) continue;   // zu leicht
    return result;
  }
  return fallback;
}
