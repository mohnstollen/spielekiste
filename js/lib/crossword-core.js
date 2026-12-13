// Kreuzworträtsel-Generator für ein festes Rechteck (schwarze Felder, nummerierte Wörter, Hinweisliste).
//
// Vorgehen: Das Raster wird zeilenweise Feld für Feld gefüllt (Buchstabe oder schwarz), mit Rücksetzen,
// wenn eine waagerechte oder senkrechte Buchstabenfolge kein Wort mehr werden kann (Präfixbaum).
// Jeder Versuch hat ein Knotenlimit; danach beginnt ein neuer Versuch mit anderem Zufall.
// Gleiche Rätselnummer + gleiche Einstellungen + gleiche Wortliste ergeben immer dasselbe Rätsel.
// Grenze: Raster bis 13 Spalten (breitere Raster brauchen deutlich länger).

export const LEVELS = {
  leicht: { label: 'Leicht', pool: 2500, clue: 'first' },
  mittel: { label: 'Mittel', pool: 5000, clue: 'top2' },
  schwer: { label: 'Schwer', pool: Infinity, clue: 'any' },
};

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const toAscii = s => s.replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE');
const key = s => toAscii(s.toUpperCase()).replace(/[^A-Z]/g, '');

// Wortvorrat für Stufe und Raster vorbereiten (einmal je Einstellung, das Ergebnis lässt sich wiederverwenden)
export function preparePool(words, { level = 'mittel', umlauts = false, w, h }) {
  const lv = LEVELS[level] || LEVELS.mittel;
  const maxLen = Math.max(w, h);
  const pool = [];
  const n = Math.min(words.length, lv.pool);
  for (let i = 0; i < n; i++) {
    const [grid, score, clueStr] = words[i];
    const cells = [...(umlauts ? grid : toAscii(grid))];
    if (cells.length < 3 || cells.length > maxLen) continue;
    const clues = clueStr.split('|');
    pool.push({ cells, text: cells.join(''), key: key(grid), score, clues, clueKeys: clues.map(key) });
  }
  return pool;
}

export function generate(pool, { w, h, seed, level = 'mittel', solutionWord = true, maxBlack = 0.4, nodeLimit = 15000, maxAttempts = 1500 }) {
  const rand = rng(seed * 7919 + w * 131 + h * 17 + (level === 'leicht' ? 1 : level === 'mittel' ? 2 : 3));
  const trie = pool.trie || (pool.trie = buildTrie(pool));
  // Klappt es nicht, gibt es etwas mehr Spielraum für schwarze Felder (bleibt trotzdem reproduzierbar)
  for (const extra of [0, 0.04, 0.08]) {
    for (let a = 0; a < maxAttempts; a++) {
      const grid = fillOnce(pool, trie, w, h, rand, maxBlack + extra, nodeLimit);
      if (grid) return finish(grid, pool, { w, h, level, rand, solutionWord, attempts: a + 1 });
    }
  }
  return null;
}

// Präfixbaum über den Wortvorrat; min = kürzester Weg zu einem Wortende
function buildTrie(pool) {
  const mk = () => ({ ch: {}, keys: [], end: -1, min: 99 });
  const root = mk();
  pool.forEach((p, wi) => {
    let n = root;
    for (const c of p.cells) { if (!n.ch[c]) { n.ch[c] = mk(); n.keys.push(c); } n = n.ch[c]; }
    if (n.end < 0) n.end = wi;
  });
  (function minRem(n) {
    let m = n.end >= 0 ? 0 : 99;
    for (const k of n.keys) m = Math.min(m, 1 + minRem(n.ch[k]));
    return (n.min = m);
  })(root);
  return root;
}

// Füllt das Raster Feld für Feld (zeilenweise) mit Rücksetzen. Jedes Feld wird Buchstabe oder schwarz.
// Regeln: waagerechte und senkrechte Buchstabenfolgen sind entweder 1 lang oder ein Wort (≥ 3) aus dem Vorrat;
// jeder Buchstabe gehört zu mindestens einem Wort; kein Wort doppelt, keine Wortfamilie doppelt
// (gleicher Anfang), keine zwei Wörter, von denen eins Hinweis des anderen ist.
function fillOnce(pool, trie, w, h, rand, maxBlackFrac, nodeLimit) {
  const N = w * h, maxBlack = Math.floor(N * maxBlackFrac);
  const cell = new Array(N).fill(null), hWord = new Uint8Array(N);
  const vNode = new Array(w).fill(null), vLen = new Int32Array(w);
  const usedW = new Set(), prefixes = new Map(), keys = new Map(), clueKeys = new Map();
  let blacks = 0, nodes = 0;
  const inc = (m, k, d) => { const v = (m.get(k) || 0) + d; if (v) m.set(k, v); else m.delete(k); };
  const stem = k => k.slice(0, Math.min(5, k.length));

  function allowed(wi) {
    const word = pool[wi];
    if (usedW.has(wi) || keys.has(word.key) || clueKeys.has(word.key) || prefixes.has(stem(word.key))) return false;
    for (let l = 3; l < Math.min(5, word.key.length); l++) if (keys.has(word.key.slice(0, l))) return false;   // ZEIT … ZEITUNG
    for (const ck of word.clueKeys) if (keys.has(ck)) return false;
    return true;
  }
  function use(wi, d) {
    const word = pool[wi];
    if (d > 0) usedW.add(wi); else usedW.delete(wi);
    inc(keys, word.key, d);
    for (let l = 3; l <= Math.min(5, word.key.length); l++) inc(prefixes, word.key.slice(0, l), d);
    for (const ck of word.clueKeys) inc(clueKeys, ck, d);
  }
  // Ende einer Folge: -1 = kein Wort (Länge 0/1), -2 = ungültig, sonst Wortnummer
  function endRun(node, len) {
    if (len <= 1) return -1;
    if (len === 2 || node.end < 0 || !allowed(node.end)) return -2;
    return node.end;
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function rec(i, hNode, hLen) {
    if (++nodes > nodeLimit) return false;
    if (i === N) return true;
    const r = Math.floor(i / w), c = i % w;
    if (c === 0) { hNode = null; hLen = 0; }
    const vn = vNode[c], vl = vLen[c];
    const hc = hNode || trie, vc = vn || trie;
    const opts = [];
    for (const k of hc.keys) if (vc.ch[k]) opts.push(k);
    shuffle(opts);
    if (blacks < maxBlack) {
      const eager = hLen >= 3 && hNode.end >= 0 ? 0.2 : 1.2;   // schwarz bevorzugt, wo gerade ein Wort endet
      opts.splice(Math.min(Math.floor(rand() * (opts.length + 1) * eager), opts.length), 0, '#');
    }
    for (const o of opts) {
      if (o === '#') {
        if (r === h - 1 && hLen === 1 && (r === 0 || cell[i - 1 - w] === '#')) continue;   // Einzelbuchstabe unten
        if (r > 0 && c > 0 && cell[i - 1] === '#' && cell[i - w] === '#' && cell[i - w - 1] === '#') continue;   // kein 2×2-Block schwarz
        const hw = endRun(hc, hLen); if (hw === -2) continue;
        if (hw >= 0) use(hw, 1);
        const vw = endRun(vc, vl);
        if (vw === -2 || (vl === 1 && !hWord[i - w])) { if (hw >= 0) use(hw, -1); continue; }
        if (vw >= 0) use(vw, 1);
        if (hw >= 0) for (let k = 1; k <= hLen; k++) hWord[i - k] = 1;
        cell[i] = '#'; blacks++; vNode[c] = null; vLen[c] = 0;
        if (rec(i + 1, null, 0)) return true;
        blacks--; cell[i] = null; vNode[c] = vn; vLen[c] = vl;
        if (hw >= 0) { use(hw, -1); for (let k = 1; k <= hLen; k++) hWord[i - k] = 0; }
        if (vw >= 0) use(vw, -1);
      } else {
        const nh = hc.ch[o], nv = vc.ch[o];
        if (hLen >= 1 && nh.min > w - 1 - c) continue;   // Wort passt nicht mehr bis zum Rand
        if (vl >= 1 && nv.min > h - 1 - r) continue;
        let hw = -1, vw = -1;
        if (c === w - 1) {
          hw = endRun(nh, hLen + 1); if (hw === -2) continue;
          if (hLen === 0 && (r === h - 1 ? vl === 0 : false)) continue;
        }
        if (hw >= 0) use(hw, 1);
        if (r === h - 1) {
          vw = endRun(nv, vl + 1);
          const lonely = vl === 0 && !(c === w - 1 ? hw >= 0 : true);
          if (vw === -2 || lonely) { if (hw >= 0) use(hw, -1); continue; }
          if (vw >= 0) use(vw, 1);
        }
        if (hw >= 0) for (let k = 0; k <= hLen; k++) hWord[i - k] = 1;
        cell[i] = o; vNode[c] = nv; vLen[c] = vl + 1;
        if (rec(i + 1, nh, hLen + 1)) return true;
        cell[i] = null; vNode[c] = vn; vLen[c] = vl;
        if (hw >= 0) { use(hw, -1); for (let k = 0; k <= hLen; k++) hWord[i - k] = 0; }
        if (vw >= 0) use(vw, -1);
      }
    }
    return false;
  }
  return rec(0, null, 0) ? cell.map(x => x === '#' ? null : x) : null;
}

// Wörter aus dem fertigen Raster lesen
function readEntries(grid, w, h, pool) {
  const byText = pool.byText || (pool.byText = new Map(pool.map((p, i) => [p.text, i]).reverse()));
  const placed = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    for (const d of [1, 2]) {
      const dr = d === 2 ? 1 : 0, dc = d === 1 ? 1 : 0;
      const pr = r - dr, pc = c - dc;
      if (grid[r * w + c] === null || (pr >= 0 && pc >= 0 && grid[pr * w + pc] !== null)) continue;
      let t = '', rr = r, cc = c;
      while (rr < h && cc < w && grid[rr * w + cc] !== null) { t += grid[rr * w + cc]; rr += dr; cc += dc; }
      if ([...t].length >= 3) placed.push({ wi: byText.get(t), r, c, d });
    }
  }
  return placed;
}

function finish(grid, pool, { w, h, level, rand, solutionWord, attempts }) {
  const placed = readEntries(grid, w, h, pool);
  const lv = LEVELS[level] || LEVELS.mittel;

  // Nummerieren: Startfelder zeilenweise von links oben
  const startNum = new Map();
  const starts = [...new Set(placed.map(p => p.r * w + p.c))].sort((a, b) => a - b);
  starts.forEach((idx, i) => startNum.set(idx, i + 1));

  // Hinweise wählen: jede Formulierung nur einmal im Rätsel, nie ein Lösungswort als Hinweis
  const answers = new Set(placed.map(p => pool[p.wi].key));
  const usedClues = new Set();
  const entries = placed.map(p => {
    const word = pool[p.wi];
    const opts = word.clues.map((c, i) => ({ c, k: word.clueKeys[i] })).filter(o => !answers.has(o.k));
    let order = opts;
    if (lv.clue === 'top2') order = opts.slice(0, 2).sort(() => rand() - .5).concat(opts.slice(2));
    else if (lv.clue === 'any') order = opts.slice().sort(() => rand() - .5);
    const pick = order.find(o => !usedClues.has(o.c.toLowerCase())) || order[0] || { c: word.clues[0] };
    usedClues.add(pick.c.toLowerCase());
    return { num: startNum.get(p.r * w + p.c), dir: p.d === 1 ? 'across' : 'down', r: p.r, c: p.c,
      answer: word.text, len: word.cells.length, clue: pick.c };
  }).sort((a, b) => a.num - b.num);

  const out = { w, h, grid, entries, attempts, solution: null };
  if (solutionWord) out.solution = pickSolution(grid, w, h, pool, answers, rand);
  return out;
}

// Lösungswort: ein Wort aus dem Vorrat, dessen Buchstaben auf verschiedene, gut verteilte Felder fallen
function pickSolution(grid, w, h, pool, answers, rand) {
  const cands = pool.filter(p => p.cells.length >= 6 && p.cells.length <= 10 && !answers.has(p.key));
  for (let tries = 0; tries < 300 && cands.length; tries++) {
    const word = cands[Math.floor(rand() * cands.length)];
    const taken = [];
    let ok = true;
    for (const ch of word.cells) {
      const options = [];
      grid.forEach((g, idx) => { if (g === ch && !taken.includes(idx)) options.push(idx); });
      if (!options.length) { ok = false; break; }
      // möglichst weit weg von den schon gewählten Feldern
      let bestIdx = -1, bestD = -1;
      for (let k = 0; k < Math.min(options.length, 12); k++) {
        const idx = options[Math.floor(rand() * options.length)];
        const r = Math.floor(idx / w), c = idx % w;
        let d = taken.length ? Infinity : rand();
        for (const t of taken) d = Math.min(d, Math.abs(Math.floor(t / w) - r) + Math.abs(t % w - c));
        if (d > bestD) { bestD = d; bestIdx = idx; }
      }
      taken.push(bestIdx);
    }
    if (ok) return { word: word.text, cells: taken };
  }
  return null;
}
