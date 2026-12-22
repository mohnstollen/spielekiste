// Kakuro: Weiße Felder bekommen Ziffern 1–9. Jede waagerechte und senkrechte Folge weißer Felder
// („Abschnitt“) ergibt die Summe im Feld links davon bzw. darüber; innerhalb eines Abschnitts
// kommt keine Ziffer doppelt vor.
// Ein Rätsel ist { w, h, white: [bool], runs: [{ cells, sum, dir: 'a'|'d', clue }], solution }.
// clue = Index des schwarzen Felds mit der Summe. Zeile 0 und Spalte 0 sind immer schwarz.

const ALL = 0x3FE;
function popcnt(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }
const lowBit = m => 31 - Math.clz32(m & -m);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Ziffernmengen (Bitmasken) mit size Ziffern und Summe sum
const COMBOS = new Map();
function combosFor(size, sum) {
  const key = size * 100 + sum;
  if (!COMBOS.has(key)) {
    const out = [];
    const rec = (d, left, s, m) => {
      if (!left) { if (s === sum) out.push(m); return; }
      for (let x = d; x <= 9 && s + x <= sum; x++) rec(x + 1, left - 1, s + x, m | (1 << x));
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

// Abschnitte aus dem Muster ablesen
export function findRuns(w, h, white) {
  const runs = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = r * w + c;
    if (white[i]) continue;
    if (c + 1 < w && white[i + 1]) { const cells = []; for (let k = c + 1; k < w && white[r * w + k]; k++) cells.push(r * w + k); runs.push({ cells, dir: 'a', clue: i }); }
    if (r + 1 < h && white[i + w]) { const cells = []; for (let k = r + 1; k < h && white[k * w + c]; k++) cells.push(k * w + c); runs.push({ cells, dir: 'd', clue: i }); }
  }
  return runs;
}

function context(p) {
  const runs = p.runs.map(r => ({ cells: r.cells, combos: combosFor(r.cells.length, r.sum) }));
  const runsOf = [...Array(p.w * p.h)].map(() => []);
  runs.forEach((r, k) => r.cells.forEach(i => runsOf[i].push(k)));
  const peers = runsOf.map((ks, i) => [...new Set(ks.flatMap(k => runs[k].cells))].filter(x => x !== i));
  return { runs, runsOf, peers, cells: p.white.map((b, i) => (b ? i : -1)).filter(i => i >= 0) };
}

// Stufe 1: Einer + passende Zerlegungen · 2: + Paarung, sichere Ziffern (versteckte Einer im Abschnitt)
// 3: + nackte Paare im Abschnitt, jede Ziffer einzeln gegen ihre Zerlegungen prüfen
function run(ctx, cand, level) {
  const done = new Uint8Array(cand.length);
  const elim = (i, m) => { if (cand[i] & m) { cand[i] &= ~m; return true; } return false; };
  for (let guard = 0; guard < 3000; guard++) {
    let ch = false;
    for (const i of ctx.cells) {
      if (done[i] || popcnt(cand[i]) !== 1) continue;
      done[i] = 1; ch = true;
      for (const q of ctx.peers[i]) if (cand[q] & cand[i]) { cand[q] &= ~cand[i]; if (!cand[q]) return 'bad'; }
    }
    if (ch) continue;
    for (const r of ctx.runs) {
      const masks = r.cells.map(i => cand[i]);
      let uni = 0, must = ALL, n = 0;
      const live = [];
      for (const set of r.combos) {
        if (!masks.every(m => m & set)) continue;
        if (level >= 2 && !fits(masks, set)) continue;
        uni |= set; must &= set; n++; live.push(set);
      }
      if (!n) return 'bad';
      for (const i of r.cells) if (cand[i] & ~uni) { cand[i] &= uni; ch = true; if (!cand[i]) return 'bad'; }
      if (level >= 2) {
        let m = must;
        while (m) {
          const d = lowBit(m); m &= m - 1;
          const where = r.cells.filter(i => cand[i] & (1 << d));
          if (!where.length) return 'bad';
          if (where.length === 1 && cand[where[0]] !== 1 << d) { cand[where[0]] = 1 << d; ch = true; }
        }
      }
      if (level >= 3 && r.cells.length > 1) {
        for (const i of r.cells) {
          let m = cand[i], keep = 0;
          while (m) {
            const d = lowBit(m), b = 1 << d; m &= m - 1;
            const others = r.cells.filter(x => x !== i).map(x => cand[x] & ~b);
            if (live.some(set => (set & b) && fits(others, set & ~b))) keep |= b;
          }
          if (keep !== cand[i]) { cand[i] = keep; ch = true; if (!keep) return 'bad'; }
        }
        // nackte Paare
        const open = r.cells.filter(i => popcnt(cand[i]) === 2);
        for (let a = 0; a < open.length; a++) for (let b = a + 1; b < open.length; b++) if (cand[open[a]] === cand[open[b]]) {
          for (const i of r.cells) if (i !== open[a] && i !== open[b]) ch = elim(i, cand[open[a]]) || ch;
        }
        if (r.cells.some(i => !cand[i])) return 'bad';
      }
    }
    if (ch) continue;
    return ctx.cells.every(i => popcnt(cand[i]) === 1) ? 'solved' : 'stuck';
  }
  return 'stuck';
}

const startCand = p => p.white.map(b => (b ? ALL : 0));
function logicRun(p, level) { const cand = startCand(p); return { r: run(context(p), cand, level), cand }; }
export function logicSolve(p, level) { return logicRun(p, level).r === 'solved'; }

export function solve(p, limit = 2, nodeLimit = 20000) {
  const ctx = context(p);
  let count = 0, nodes = 0, aborted = false;
  const sols = [];
  const rec = cand => {
    if (++nodes > nodeLimit) { aborted = true; return true; }
    const r = run(ctx, cand, 3);
    if (r === 'bad') return false;
    if (r === 'solved') { count++; sols.push(cand.map(m => (m ? lowBit(m) : 0))); return count >= limit; }
    let best = -1, bc = 99;
    for (const i of ctx.cells) { const c = popcnt(cand[i]); if (c > 1 && c < bc) { bc = c; best = i; } }
    let m = cand[best];
    while (m) { const d = lowBit(m); m &= m - 1; const nx = cand.slice(); nx[best] = 1 << d; if (rec(nx)) return true; }
    return false;
  };
  rec(startCand(p));
  return { count, solution: sols[0] || null, solutions: sols, aborted };
}

// ---------- Erzeugen ----------
// Muster: punktsymmetrisch, jeder Abschnitt 2 bis maxRun Felder lang, weiße Felder zusammenhängend.
// Schwarze Felder kommen einzeln dazu, aber nur dort, wo kein Abschnitt aus einem Feld entsteht.
function connected(w, white) {
  const cells = white.map((b, i) => (b ? i : -1)).filter(i => i >= 0);
  const seen = new Set([cells[0]]), q = [cells[0]];
  while (q.length) {
    const i = q.pop();
    for (const j of [i - w, i + w, i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1]) if (j >= 0 && white[j] && !seen.has(j)) { seen.add(j); q.push(j); }
  }
  return seen.size === cells.length;
}
function pattern(w, h, share, maxRun) {
  const white = new Array(w * h).fill(false);
  for (let r = 1; r < h; r++) for (let c = 1; c < w; c++) white[r * w + c] = true;
  const sym = i => { const r = Math.floor(i / w), c = i % w; return (h - r) * w + (w - c); };
  const inner = white.map((b, i) => (b ? i : -1)).filter(i => i >= 0);
  const target = Math.round(inner.length * share);
  const valid = () => findRuns(w, h, white).every(r => r.cells.length >= 2) && connected(w, white);
  for (let guard = 0; guard < 400; guard++) {
    const black = inner.filter(i => !white[i]).length;
    const long = new Set(findRuns(w, h, white).filter(r => r.cells.length > maxRun).flatMap(r => r.cells));
    if (black >= target && !long.size) break;
    const pool = shuffle(inner.filter(i => white[i] && (!long.size || long.has(i))));
    let placed = false;
    for (const i of pool) {
      const j = sym(i);
      white[i] = white[j] = false;
      if (valid()) { placed = true; break; }
      white[i] = white[j] = true;
    }
    if (!placed) break;
  }
  return findRuns(w, h, white).every(r => r.cells.length >= 2 && r.cells.length <= maxRun) ? white : null;
}

// Zufällige Füllung: Ziffern je Abschnitt verschieden
function fill(w, h, white) {
  const runs = findRuns(w, h, white);
  const runsOf = [...Array(w * h)].map(() => []);
  runs.forEach((r, k) => r.cells.forEach(i => runsOf[i].push(k)));
  const g = new Array(w * h).fill(0), used = new Array(runs.length).fill(0);
  const cells = white.map((b, i) => (b ? i : -1)).filter(i => i >= 0);
  let nodes = 0;
  const rec = () => {
    if (++nodes > 20000) return false;
    let best = -1, bm = 0, bc = 10;
    for (const i of cells) if (!g[i]) { const m = ~(used[runsOf[i][0]] | used[runsOf[i][1]]) & ALL, c = popcnt(m); if (c < bc) { bc = c; bm = m; best = i; } }
    if (best < 0) return true;
    const ds = []; for (let d = 1; d <= 9; d++) if (bm & (1 << d)) ds.push(d);
    for (const d of shuffle(ds)) {
      g[best] = d; for (const k of runsOf[best]) used[k] |= 1 << d;
      if (rec()) return true;
      g[best] = 0; for (const k of runsOf[best]) used[k] &= ~(1 << d);
    }
    return false;
  };
  return rec() ? { g, runs, runsOf } : null;
}

const puzzleOf = (w, h, white, runs, g) => ({ w, h, white, runs: runs.map(r => ({ cells: r.cells, dir: r.dir, clue: r.clue, sum: r.cells.reduce((s, i) => s + g[i], 0) })), solution: g.slice() });

export const SIZES = { 8: { label: '8 × 8' }, 10: { label: '10 × 10' }, 12: { label: '12 × 12' } };
export const DIFFS = {
  leicht: { label: 'Leicht', logic: 1, notBy: 0, share: 0.34, maxRun: 5 },
  mittel: { label: 'Mittel', logic: 2, notBy: 1, share: 0.3, maxRun: 6 },
  schwer: { label: 'Schwer', logic: 3, notBy: 2, share: 0.26, maxRun: 7 },
};

// Füllung so lange an Stellen ändern, an denen die Logik hängen bleibt, bis das Rätsel mit der Stufe aufgeht
export function generate(size, diffKey, { maxMs = 6000 } = {}) {
  const cfg = DIFFS[diffKey], w = size, h = size, t0 = Date.now();
  let fallback = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (fallback && Date.now() - t0 > maxMs) break;
    if (!fallback && Date.now() - t0 > maxMs * 3) break;
    const white = pattern(w, h, cfg.share, cfg.maxRun);
    if (!white) continue;
    const f = fill(w, h, white);
    if (!f) continue;
    const { g, runs, runsOf } = f;
    let solved = false;
    const steps = 60 + white.filter(Boolean).length * 3;
    for (let step = 0; step < steps; step++) {
      const p = puzzleOf(w, h, white, runs, g);
      const { r, cand } = logicRun(p, cfg.logic);
      if (r === 'solved') { solved = true; break; }
      // ein offenes Feld auf eine andere erlaubte Ziffer setzen
      const open = shuffle(f.runs.flatMap(x => x.cells).filter((i, k, a) => a.indexOf(i) === k && popcnt(cand[i]) > 1));
      let changed = false;
      for (const i of open.slice(0, 5)) {
        let used = 0;
        for (const k of runsOf[i]) for (const x of runs[k].cells) if (x !== i) used |= 1 << g[x];
        const opts = []; for (let d = 1; d <= 9; d++) if (!(used & (1 << d)) && d !== g[i]) opts.push(d);
        if (!opts.length) continue;
        // meist die Ziffer, nach der die beiden Summen die wenigsten Zerlegungen haben (eindeutiger)
        const score = d => runsOf[i].reduce((s, k) => s + combosFor(runs[k].cells.length, runs[k].cells.reduce((t, x) => t + (x === i ? d : g[x]), 0)).length, 0);
        shuffle(opts);
        g[i] = Math.random() < 0.7 ? opts.reduce((a, b) => (score(b) < score(a) ? b : a)) : opts[0];
        changed = true; break;
      }
      if (!changed) break;
    }
    if (!solved) continue;
    const p = { ...puzzleOf(w, h, white, runs, g), diff: diffKey };
    if (!fallback) fallback = { ...p, fallback: true };
    if (cfg.notBy && logicSolve(p, cfg.notBy)) continue;
    return p;
  }
  return fallback;
}
