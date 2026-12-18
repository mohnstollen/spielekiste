// Zahlenstraßen-Kern: Generator, Löser, logische Bewertung.
// Regeln: N×N-Gitter (6 oder 9), Ziffern 1..N. Schwarze Felder trennen Zeilen und Spalten in Abschnitte.
// Jede Ziffer höchstens einmal je Zeile und Spalte (auch Ziffern in schwarzen Feldern zählen mit).
// Die Ziffern jedes Abschnitts bilden eine lückenlose Folge („Straße“) in beliebiger Reihenfolge.
//
// Ein Rätsel ist { n, black: [bool], grid: [Ziffer|0] } – grid enthält Vorgaben in weißen Feldern
// und Ziffern in schwarzen Feldern (0 = leeres schwarzes Feld). Lösung: grid mit allen weißen Feldern gefüllt.

function popcnt(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }
function lowBit(m) { return 31 - Math.clz32(m & -m); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const range = (a, b) => ((1 << (b + 1)) - 1) & ~((1 << a) - 1);   // Bits a..b

// ---------- Aufbau: Zeilen, Spalten, Abschnitte ----------
const geoCache = new Map();
function geometry(n, black) {
  const key = n + ':' + black.map(b => (b ? 1 : 0)).join('');
  if (geoCache.has(key)) return geoCache.get(key);
  const lines = [], comps = [], compLine = [];
  for (let k = 0; k < n; k++) {
    for (const dir of [0, 1]) {
      const line = [];
      for (let t = 0; t < n; t++) line.push(dir === 0 ? k * n + t : t * n + k);
      lines.push(line);
      let cur = [];
      const flush = () => { if (cur.length) { comps.push(cur); compLine.push(line); cur = []; } };
      for (const i of line) { if (black[i]) flush(); else cur.push(i); }
      flush();
    }
  }
  const peers = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, p = [];
    for (let t = 0; t < n; t++) { if (t !== c) p.push(r * n + t); if (t !== r) p.push(t * n + c); }
    peers.push(p);
  }
  if (geoCache.size > 200) geoCache.clear();
  const g = { n, black, lines, comps, compLine, peers };
  geoCache.set(key, g);
  return g;
}

// ---------- Kandidaten-Zustand ----------
function initCand(n, black, grid, peers) {
  const full = range(1, n), cand = new Array(n * n).fill(0);
  for (let i = 0; i < n * n; i++) if (!black[i]) cand[i] = grid[i] ? 1 << grid[i] : full;
  for (let i = 0; i < n * n; i++) if (grid[i]) {
    const b = 1 << grid[i];
    for (const p of peers[i]) if (!black[p]) cand[p] &= ~b;
    if (!black[i]) cand[i] = b;
  }
  // Widerspruch bei den Vorgaben (doppelte Ziffer in Zeile/Spalte)
  for (let i = 0; i < n * n; i++) if (grid[i]) for (const p of peers[i]) if (grid[p] === grid[i]) return null;
  return cand;
}

// Welche Straßen-Fenster [a, a+L-1] sind für einen Abschnitt noch möglich?
// Ein Fenster passt, wenn sich jedem Feld eine eigene Ziffer aus dem Fenster zuordnen lässt (Paarung).
function matchable(masks, win) {
  const owner = new Map();
  const tryCell = (k, seen) => {
    let m = masks[k] & win;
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

// Ein Durchlauf der Abschnitts-Logik. Gibt false bei Widerspruch zurück; Änderungen meldet changed.v.
// sure = sichere Ziffern und versteckte Einer (Stufe 2) · strong = Paarungsprüfung je Kandidat (Stufe 3)
function compPass(geo, cand, changed, { strong = false, sure = false } = {}) {
  const n = geo.n;
  for (let ci = 0; ci < geo.comps.length; ci++) {
    const cells = geo.comps[ci], L = cells.length;
    const masks = cells.map(i => cand[i]);
    const wins = [];
    for (let a = 1; a + L - 1 <= n; a++) {
      const w = range(a, a + L - 1);
      if (masks.every(m => m & w) && matchable(masks, w)) wins.push(w);
    }
    if (!wins.length) return false;
    let uni = 0, inter = range(1, n);
    for (const w of wins) { uni |= w; inter &= w; }
    for (const i of cells) {
      if (cand[i] & ~uni) { cand[i] &= uni; changed.v = true; if (!cand[i]) return false; }
    }
    if (strong && L > 1) {
      // Kandidat d in Feld k nur, wenn es ein Fenster mit d gibt, in dem die übrigen Felder ohne d auskommen
      for (let k = 0; k < L; k++) {
        const i = cells[k];
        let m = cand[i], keep = 0;
        while (m) {
          const d = lowBit(m), b = 1 << d; m &= m - 1;
          const others = cells.filter(x => x !== i).map(x => cand[x] & ~b);
          if (wins.some(w => (w & b) && matchable(others, w & ~b))) keep |= b;
        }
        if (keep !== cand[i]) { cand[i] = keep; changed.v = true; if (!keep) return false; }
      }
    }
    if (sure && inter) {
      // Sichere Ziffern: kommen in jedem möglichen Fenster vor → gehören in diesen Abschnitt,
      // also raus aus dem Rest der Zeile bzw. Spalte
      for (const i of geo.compLine[ci]) if (!geo.black[i] && !cells.includes(i) && cand[i] & inter) {
        cand[i] &= ~inter; changed.v = true; if (!cand[i]) return false;
      }
      // Versteckter Einer: sichere Ziffer, die nur noch in einem Feld des Abschnitts möglich ist
      let m = inter;
      while (m) {
        const d = lowBit(m); m &= m - 1;
        const where = cells.filter(i => cand[i] & (1 << d));
        if (!where.length) return false;
        if (where.length === 1 && cand[where[0]] !== 1 << d) { cand[where[0]] = 1 << d; changed.v = true; }
      }
    }
  }
  return true;
}

// Einer in Zeile/Spalte weitergeben
function singlesPass(geo, black, cand, done, changed) {
  for (let i = 0; i < cand.length; i++) {
    if (black[i] || done[i] || popcnt(cand[i]) !== 1) continue;
    done[i] = 1;
    const b = cand[i];
    for (const p of geo.peers[i]) if (!black[p] && cand[p] & b) {
      cand[p] &= ~b; changed.v = true;
      if (!cand[p]) return false;
    }
  }
  return true;
}

// Nackte Paare/Tripel in Zeilen und Spalten (über Abschnitte hinweg)
function subsetPass(geo, black, cand, changed, maxN) {
  for (const line of geo.lines) {
    const open = line.filter(i => !black[i] && popcnt(cand[i]) > 1);
    for (let k = 2; k <= maxN; k++) {
      if (open.length <= k) continue;
      const pick = (start, chosen, mask) => {
        if (popcnt(mask) > k) return true;
        if (chosen.length === k) {
          if (popcnt(mask) !== k) return true;
          for (const i of open) if (!chosen.includes(i) && cand[i] & mask) { cand[i] &= ~mask; changed.v = true; if (!cand[i]) return false; }
          return true;
        }
        for (let s = start; s < open.length; s++) if (!pick(s + 1, [...chosen, open[s]], mask | cand[open[s]])) return false;
        return true;
      };
      if (!pick(0, [], 0)) return false;
    }
  }
  return true;
}

// Propagation bis zum Stillstand. level: 1 = Einer + Fenster · 2 = + sichere Ziffern, versteckte Einer
// 3 = + Paarungsprüfung je Kandidat, nackte Paare/Tripel. Rückgabe false = Widerspruch.
function propagate(geo, black, cand, level) {
  const done = new Uint8Array(cand.length);
  for (let guard = 0; guard < 500; guard++) {
    const changed = { v: false };
    if (!singlesPass(geo, black, cand, done, changed)) return false;
    if (changed.v) continue;
    if (!compPass(geo, cand, changed, { sure: level >= 2 })) return false;
    if (changed.v) continue;
    if (level >= 3) {
      if (!subsetPass(geo, black, cand, changed, 3)) return false;
      if (changed.v) continue;
      if (!compPass(geo, cand, changed, { sure: true, strong: true })) return false;
      if (changed.v) continue;
    }
    return true;
  }
  return true;
}

function prepare(p) { return geometry(p.n, p.black); }

// Logisch lösbar mit dieser Stufe (ohne Ausprobieren)?
export function logicSolve(p, level) {
  const geo = prepare(p);
  const cand = initCand(p.n, p.black, p.grid, geo.peers);
  if (!cand || !propagate(geo, p.black, cand, level)) return false;
  return cand.every((m, i) => p.black[i] || popcnt(m) === 1);
}

// Zählt Lösungen bis limit (Rücksetzverfahren mit Propagation). randomize = zufällige Reihenfolge (zum Füllen).
export function solve(p, limit = 2, { randomize = false, nodeLimit = 200000 } = {}) {
  const geo = prepare(p), black = p.black, N = p.n * p.n;
  const start = initCand(p.n, black, p.grid, geo.peers);
  if (!start) return { count: 0, solution: null, aborted: false };
  let count = 0, solution = null, nodes = 0, aborted = false;
  const rec = cand => {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    if (!propagate(geo, black, cand, 1)) return false;
    let best = -1, bc = 99;
    for (let i = 0; i < N; i++) if (!black[i]) { const c = popcnt(cand[i]); if (c > 1 && c < bc) { bc = c; best = i; } }
    if (best < 0) {
      count++;
      if (!solution) solution = cand.map((m, i) => (black[i] ? p.grid[i] : lowBit(m)));
      return count >= limit;
    }
    const ds = []; let m = cand[best];
    while (m) { ds.push(lowBit(m)); m &= m - 1; }
    if (randomize) shuffle(ds);
    for (const d of ds) {
      const next = cand.slice(); next[best] = 1 << d;
      if (rec(next)) return true;
    }
    return false;
  };
  rec(start);
  return { count, solution, aborted };
}

// ---------- Erzeugen ----------
// Schwarzes Muster, punktsymmetrisch (180°). Keine 2×2-Blöcke aus Schwarz, jede Zeile/Spalte hat Weiß.
function blackPattern(n, share) {
  const N = n * n, black = new Array(N).fill(false);
  const target = Math.round(N * share);
  let count = 0, tries = 0;
  while (count < target && tries++ < 2000) {
    const i = Math.floor(Math.random() * N), j = N - 1 - i;
    if (black[i]) continue;
    black[i] = black[j] = true;
    const bad = [i, j].some(x => {
      const r = Math.floor(x / n), c = x % n;
      for (const [dr, dc] of [[0, 0], [0, -1], [-1, 0], [-1, -1]]) {
        const r0 = r + dr, c0 = c + dc;
        if (r0 < 0 || c0 < 0 || r0 + 1 >= n || c0 + 1 >= n) continue;
        if (black[r0 * n + c0] && black[r0 * n + c0 + 1] && black[(r0 + 1) * n + c0] && black[(r0 + 1) * n + c0 + 1]) return true;
      }
      // höchstens n-2 schwarze Felder je Zeile/Spalte
      let rb = 0, cb = 0;
      for (let t = 0; t < n; t++) { rb += black[r * n + t]; cb += black[t * n + c]; }
      return rb > n - 3 || cb > n - 3;
    });
    if (bad) { black[i] = black[j] = false; continue; }
    count += i === j ? 1 : 2;
  }
  return black;
}

// Ziffern für schwarze Felder: nur solche, die in Zeile und Spalte sonst nicht vorkommen
function fillBlackDigits(n, black, sol, share) {
  const g = sol.slice();
  const idx = shuffle(black.map((b, i) => (b ? i : -1)).filter(i => i >= 0));
  for (const i of idx) {
    if (Math.random() >= share) continue;
    const r = Math.floor(i / n), c = i % n;
    let used = 0;
    for (let t = 0; t < n; t++) { used |= 1 << g[r * n + t]; used |= 1 << g[t * n + c]; }
    const free = range(1, n) & ~used, opts = [];
    for (let d = 1; d <= n; d++) if (free & (1 << d)) opts.push(d);
    if (opts.length) g[i] = opts[Math.floor(Math.random() * opts.length)];
  }
  return g;
}

// level: welche Logikstufe genügt (maxBy) bzw. nicht genügen darf (notBy)
export const SIZES = { 6: { label: '6 × 6', share: 0.22 }, 9: { label: '9 × 9', share: 0.24 } };
// target = so viele Vorgaben (weiße Felder) bleiben mindestens stehen, je Größe
export const DIFFS = {
  leicht: { label: 'Leicht', logic: 1, notBy: 0, maxBy: 1, blackDigits: 0.55, target: { 6: 9, 9: 22 } },
  mittel: { label: 'Mittel', logic: 2, notBy: 1, maxBy: 2, blackDigits: 0.45, target: { 6: 6, 9: 14 } },
  schwer: { label: 'Schwer', logic: 3, notBy: 2, maxBy: 3, blackDigits: 0.35, target: { 6: 0, 9: 0 } },
  extrem: { label: 'Extrem', logic: 0, notBy: 3, maxBy: 0, blackDigits: 0.3, target: { 6: 0, 9: 0 } },
};

// Liefert { n, black, grid (Rätsel), solution, clues, level } oder den besten Versuch
export function generate(n, diffKey, { maxMs = 4000 } = {}) {
  const cfg = DIFFS[diffKey], N = n * n, t0 = Date.now();
  let fallback = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    if (fallback && Date.now() - t0 > maxMs) break;
    const black = blackPattern(n, SIZES[n].share);
    const geo = geometry(n, black);
    if (geo.comps.some(c => c.length === n)) continue;   // volle Zeilen ohne Trenner vermeiden
    // Lösung füllen
    const empty = { n, black, grid: new Array(N).fill(0) };
    const f = solve(empty, 1, { randomize: true, nodeLimit: 4000 });
    if (!f.solution) continue;
    const full = fillBlackDigits(n, black, f.solution, cfg.blackDigits);
    const puz = full.slice();
    // Vorgaben entfernen (paarweise symmetrisch), solange eindeutig und mit der Stufe lösbar
    const order = shuffle([...Array(Math.ceil(N / 2)).keys()]);
    let clues = puz.filter((v, k) => v && !black[k]).length;
    for (const i of order) {
      if (clues <= cfg.target[n]) break;
      const j = N - 1 - i;
      const cells = [i, j].filter((x, k, a) => a.indexOf(x) === k && !black[x] && puz[x]);
      if (!cells.length) continue;
      const keep = cells.map(x => puz[x]);
      cells.forEach(x => { puz[x] = 0; });
      const test = { n, black, grid: puz };
      // logisch lösbar ⇒ eindeutig; bei „Extrem“ genügt Eindeutigkeit
      let ok;
      if (cfg.logic) ok = logicSolve(test, cfg.logic);
      else { const r = solve(test, 2, { nodeLimit: 30000 }); ok = r.count === 1 && !r.aborted; }
      if (ok) clues -= cells.length; else cells.forEach((x, k) => { puz[x] = keep[k]; });
    }
    // Bei „Extrem“ zusätzlich schwarze Ziffern weglassen, wenn es eindeutig bleibt
    if (!cfg.logic) {
      for (const i of shuffle([...Array(N).keys()])) {
        if (!black[i] || !puz[i]) continue;
        const d = puz[i]; puz[i] = 0;
        const r = solve({ n, black, grid: puz }, 2, { nodeLimit: 30000 });
        if (r.count !== 1 || r.aborted) puz[i] = d;
      }
    }
    const p = { n, black, grid: puz };
    const check = solve(p, 2, { nodeLimit: 100000 });
    if (check.count !== 1 || check.aborted) continue;
    const solution = full.map((v, k) => (black[k] ? puz[k] : v));
    const result = { n, black, grid: puz, solution, clues: puz.filter((v, k) => v && !black[k]).length, diff: diffKey };
    if (!fallback) fallback = { ...result, fallback: true };
    if (cfg.notBy && logicSolve(p, cfg.notBy)) continue;   // zu leicht
    if (cfg.maxBy && !logicSolve(p, cfg.maxBy)) continue;  // zu schwer
    return result;
  }
  return fallback;
}

// Ermittelt die Logikstufe (1–3) oder 4 = braucht Ausprobieren
export function rate(p) {
  for (let l = 1; l <= 3; l++) if (logicSolve(p, l)) return l;
  return 4;
}

// Prüft eine fertige Belegung gegen die Regeln (für Tests)
export function checkSolution(p, sol) {
  const geo = prepare(p), n = p.n;
  for (let i = 0; i < n * n; i++) {
    if (p.black[i]) { if (sol[i] !== p.grid[i]) return 'schwarz verändert'; continue; }
    if (!(sol[i] >= 1 && sol[i] <= n)) return 'leer';
    if (p.grid[i] && p.grid[i] !== sol[i]) return 'Vorgabe verändert';
  }
  for (const line of geo.lines) {
    const seen = new Set();
    for (const i of line) if (sol[i]) { if (seen.has(sol[i])) return 'doppelt'; seen.add(sol[i]); }
  }
  for (const c of geo.comps) {
    const v = c.map(i => sol[i]);
    if (Math.max(...v) - Math.min(...v) !== c.length - 1) return 'keine Straße';
  }
  return null;
}
