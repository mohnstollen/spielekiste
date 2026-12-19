// Gemeinsame Helfer für Rätsel auf lateinischen Quadraten (Futoshiki, Rechenquadrat):
// n×n, jede Ziffer 1..n genau einmal je Zeile und Spalte.
export function popcnt(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }
export const lowBit = m => 31 - Math.clz32(m & -m);
export const highBit = m => 31 - Math.clz32(m);
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const fullMask = n => ((1 << (n + 1)) - 1) & ~1;

const geoCache = {};
// Zeilen und Spalten als Einheiten, dazu Nachbarn je Feld
export function latinGeo(n) {
  if (geoCache[n]) return geoCache[n];
  const units = [];
  for (let k = 0; k < n; k++) {
    units.push([...Array(n).keys()].map(t => k * n + t));
    units.push([...Array(n).keys()].map(t => t * n + k));
  }
  const peers = [...Array(n * n)].map((_, i) => {
    const r = Math.floor(i / n), c = i % n, p = [];
    for (let t = 0; t < n; t++) { if (t !== c) p.push(r * n + t); if (t !== r) p.push(t * n + c); }
    return p;
  });
  const nb = [...Array(n * n)].map((_, i) => {
    const r = Math.floor(i / n), c = i % n;
    return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n).map(([a, b]) => a * n + b);
  });
  return (geoCache[n] = { n, units, peers, nb });
}

// Zufälliges lateinisches Quadrat (Rücksetzverfahren mit zufälliger Reihenfolge)
export function randomLatin(n) {
  const g = new Array(n * n).fill(0), R = new Array(n).fill(0), C = new Array(n).fill(0);
  const rec = i => {
    if (i === n * n) return true;
    const r = Math.floor(i / n), c = i % n;
    for (const d of shuffle([...Array(n).keys()].map(x => x + 1))) {
      const b = 1 << d;
      if ((R[r] | C[c]) & b) continue;
      g[i] = d; R[r] |= b; C[c] |= b;
      if (rec(i + 1)) return true;
      R[r] &= ~b; C[c] &= ~b;
    }
    g[i] = 0;
    return false;
  };
  rec(0);
  return g;
}

// Einer weitergeben und versteckte Einer finden. Rückgabe false = Widerspruch. done merkt bearbeitete Einer.
export function latinSingles(geo, cand, done, changed) {
  for (let i = 0; i < cand.length; i++) {
    if (done[i] || popcnt(cand[i]) !== 1) continue;
    done[i] = 1; changed.v = true;
    for (const p of geo.peers[i]) if (cand[p] & cand[i]) { cand[p] &= ~cand[i]; if (!cand[p]) return false; }
  }
  for (const u of geo.units) for (let d = 1; d <= geo.n; d++) {
    const b = 1 << d; let w = -1, k = 0;
    for (const i of u) if (cand[i] & b) { w = i; k++; }
    if (!k) return false;
    if (k === 1 && cand[w] !== b) { cand[w] = b; changed.v = true; }
  }
  return true;
}

// Nackte und versteckte Teilmengen der Größe 2..maxN in Zeilen und Spalten
export function latinSubsets(geo, cand, maxN, changed) {
  const n = geo.n;
  for (let size = 2; size <= maxN; size++) for (const u of geo.units) {
    if (!cand.every(Boolean)) return false;
    const open = u.filter(i => popcnt(cand[i]) > 1);
    if (open.length <= size) continue;
    const pick = (s, chosen, m) => {
      if (popcnt(m) > size) return;
      if (chosen.length === size) {
        if (popcnt(m) === size) for (const i of open) if (!chosen.includes(i) && cand[i] & m) { cand[i] &= ~m; changed.v = true; }
        return;
      }
      for (let k = s; k < open.length; k++) pick(k + 1, [...chosen, open[k]], m | cand[open[k]]);
    };
    pick(0, [], 0);
    // versteckt: size Ziffern, die nur in size Feldern vorkommen
    // Ziffern, die in der Einheit schon feststehen, zählen nicht mit
    let fixed = 0;
    for (const i of u) if (popcnt(cand[i]) === 1) fixed |= cand[i];
    const ds = [];
    for (let d = 1; d <= n; d++) if (!(fixed & (1 << d)) && open.some(i => cand[i] & (1 << d))) ds.push(d);
    const pickD = (s, chosen) => {
      if (chosen.length === size) {
        const m = chosen.reduce((a, d) => a | (1 << d), 0), cells = open.filter(i => cand[i] & m);
        if (cells.length === size) for (const i of cells) if (cand[i] & ~m) { cand[i] &= m; changed.v = true; }
        return;
      }
      for (let k = s; k < ds.length; k++) pickD(k + 1, [...chosen, ds[k]]);
    };
    pickD(0, []);
  }
  return cand.every(Boolean);
}
