// Sudoku-Kern: Löser, logische Bewertung, Generator.
// variant 'classic' = normales Sudoku, 'x' = X-Sudoku (beide Diagonalen enthalten ebenfalls 1–9 je einmal).
export const ROW = [], COL = [], BOX = [];
for (let i = 0; i < 81; i++) { ROW[i] = Math.floor(i / 9); COL[i] = i % 9; BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3); }
export const DIAG1 = [...Array(9).keys()].map(k => k * 10), DIAG2 = [...Array(9).keys()].map(k => k * 8 + 8);
const ALL = 0x3FE; // Bits 1..9
export function popcnt(m) { let n = 0; while (m) { m &= m - 1; n++; } return n; }
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Einheiten je Variante: UNITS (Listen von Feldern), CU (Einheiten je Feld), PEERS
const GEO = {};
function geo(variant = 'classic') {
  if (GEO[variant]) return GEO[variant];
  const UNITS = [];
  for (let k = 0; k < 9; k++) {
    UNITS.push([...Array(81).keys()].filter(i => ROW[i] === k));
    UNITS.push([...Array(81).keys()].filter(i => COL[i] === k));
    UNITS.push([...Array(81).keys()].filter(i => BOX[i] === k));
  }
  if (variant === 'x') UNITS.push(DIAG1, DIAG2);
  const CU = [...Array(81)].map(() => []);
  UNITS.forEach((u, k) => u.forEach(i => CU[i].push(k)));
  const PEERS = [...Array(81)].map((_, i) => [...new Set(CU[i].flatMap(k => UNITS[k]))].filter(p => p !== i).sort((a, b) => a - b));
  return (GEO[variant] = { UNITS, CU, PEERS });
}
export const UNITS = geo('classic').UNITS;
export function unitsOf(variant) { return geo(variant).UNITS; }

// Backtracking-Löser: zählt Lösungen bis limit, merkt sich die erste
export function solve(g0, limit = 2, randomize = false, variant = 'classic') {
  const { UNITS: U, CU } = geo(variant);
  const g = g0.slice(), M = new Array(U.length).fill(0);
  for (let i = 0; i < 81; i++) if (g[i]) {
    const v = 1 << g[i];
    for (const k of CU[i]) { if (M[k] & v) return { count: 0, solution: null }; M[k] |= v; }
  }
  let count = 0, solution = null;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const used = i => { let m = 0; for (const k of CU[i]) m |= M[k]; return m; };
  function rec() {
    let best = -1, bestMask = 0, bestCnt = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = ~used(i) & ALL;
      const n = popcnt(m);
      if (n < bestCnt) { best = i; bestMask = m; bestCnt = n; if (n <= 1) break; }
    }
    if (best < 0) { count++; if (!solution) solution = g.slice(); return count >= limit; }
    if (bestCnt === 0) return false;
    const order = randomize ? shuffle(digits.slice()) : digits;
    for (const d of order) {
      const v = 1 << d;
      if (!(bestMask & v)) continue;
      g[best] = d; for (const k of CU[best]) M[k] |= v;
      if (rec()) return true;
      g[best] = 0; for (const k of CU[best]) M[k] &= ~v;
    }
    return false;
  }
  rec();
  return { count, solution };
}

// Logischer Löser – Stufe 1: Nackte Einer · 2: + Versteckte Einer
// 3: + Block-/Linien-Interaktion, Paare · 4: + Tripel, X-Wing
function combos(arr,n,start=0,cur=[],out=[]){if(cur.length===n){out.push(cur.slice());return out;}for(let i=start;i<arr.length;i++){cur.push(arr[i]);combos(arr,n,i+1,cur,out);cur.pop();}return out;}
export function logicSolve(g0, level, variant = 'classic'){
  const { UNITS: U, CU, PEERS } = geo(variant);
  const g=g0.slice(), cand=new Array(81).fill(0);
  for(let i=0;i<81;i++) if(!g[i]){let used=0;for(const p of PEERS[i])if(g[p])used|=1<<g[p];cand[i]=~used&ALL;}
  const place=(i,d)=>{g[i]=d;cand[i]=0;for(const p of PEERS[i])cand[p]&=~(1<<d);};
  const elim=(i,m)=>{if(cand[i]&m){cand[i]&=~m;return true;}return false;};
  for(;;){
    let empty=0;
    for(let i=0;i<81;i++) if(!g[i]){ if(!cand[i]) return false; empty++; }
    if(!empty) return true;
    let i1=-1; for(let i=0;i<81;i++) if(!g[i]&&popcnt(cand[i])===1){i1=i;break;}
    if(i1>=0){place(i1,Math.log2(cand[i1]));continue;}
    if(level<2) return false;
    let done=false;
    for(const u of U){for(let d=1;d<=9&&!done;d++){let w=-1,n=0;for(const i of u)if(!g[i]&&(cand[i]&(1<<d))){w=i;n++;}if(n===1){place(w,d);done=true;}}if(done)break;}
    if(done) continue;
    if(level<3) return false;
    let ch=false;
    // Block-/Linien-Interaktion: liegen alle Kandidaten einer Einheit auch in einer anderen, fallen sie dort sonst weg
    for(let d=1;d<=9;d++){const b=1<<d;
      for(let ui=0;ui<U.length;ui++){const u=U[ui],cells=u.filter(i=>cand[i]&b);if(cells.length<2)continue;
        for(const k of CU[cells[0]]){if(k===ui||!cells.every(i=>CU[i].includes(k)))continue;
          for(const i of U[k]) if(!u.includes(i)) ch=elim(i,b)||ch;}
      }}
    if(ch) continue;
    // nackte und versteckte Paare (Stufe 3), Tripel (Stufe 4)
    const maxN = level>=4?3:2;
    for(let n=2;n<=maxN&&!ch;n++) for(const u of U){
      const em=u.filter(i=>!g[i]); if(em.length<=n) continue;
      for(const c of combos(em,n)){let m=0;for(const i of c)m|=cand[i];
        if(popcnt(m)===n) for(const i of em) if(!c.includes(i)) ch=elim(i,m)||ch;}
      const ds=[];for(let d=1;d<=9;d++)if(em.some(i=>cand[i]&(1<<d)))ds.push(d);
      for(const c of combos(ds,n)){let m=0;for(const d of c)m|=1<<d;
        const cells=em.filter(i=>cand[i]&m);
        if(cells.length===n) for(const i of cells) ch=elim(i,~m&ALL)||ch;}
    }
    if(ch) continue;
    if(level<4) return false;
    // X-Wing
    for(let d=1;d<=9&&!ch;d++){const b=1<<d;
      for(const [A,Bk] of [[ROW,COL],[COL,ROW]]){
        const pos=[];for(let r=0;r<9;r++){const cs=[];for(let i=0;i<81;i++)if(A[i]===r&&(cand[i]&b))cs.push(Bk[i]);pos.push(cs);}
        for(let r1=0;r1<9;r1++)if(pos[r1].length===2)for(let r2=r1+1;r2<9;r2++)
          if(pos[r2].length===2&&pos[r2][0]===pos[r1][0]&&pos[r2][1]===pos[r1][1])
            for(let i=0;i<81;i++) if(A[i]!==r1&&A[i]!==r2&&pos[r1].includes(Bk[i])) ch=elim(i,b)||ch;
      }}
    if(ch) continue;
    return false;
  }
}

// target = Zielanzahl Vorgaben (0 = so wenige wie möglich)
// logic = beim Entfernen muss es mit dieser Stufe lösbar bleiben
// notBy = darf mit dieser Stufe NICHT lösbar sein (sonst zu leicht)
// maxBy = muss mit dieser Stufe lösbar sein (sonst zu schwer)
export const DIFFS = {
  leicht:  { label: 'Leicht',      target: 40, logic: 1, notBy: 0, maxBy: 0 },
  mittel:  { label: 'Mittel',      target: 32, logic: 2, notBy: 1, maxBy: 0 },
  schwer:  { label: 'Schwer',      target: 28, logic: 3, notBy: 2, maxBy: 0 },
  experte: { label: 'Sehr schwer', target: 0,  logic: 0, notBy: 2, maxBy: 4 },
  extrem:  { label: 'Extrem',      target: 0,  logic: 0, notBy: 4, maxBy: 0 },
};
// X-Sudoku: die Diagonalen helfen mit, daher reichen etwas weniger Vorgaben
const X_TARGET = { leicht: 36, mittel: 28, schwer: 24, experte: 0, extrem: 0 };

export function generate(diffKey, variant = 'classic') {
  const cfg = DIFFS[diffKey], target = variant === 'x' ? X_TARGET[diffKey] : cfg.target;
  let fallback = null;
  for (let attempt = 0; attempt < 120; attempt++) {
    const sol = solve(new Array(81).fill(0), 1, true, variant).solution;
    const puz = sol.slice();
    let clues = 81;
    const order = shuffle([...Array(41).keys()]); // Paare i / 80-i → symmetrisches Bild
    for (const i of order) {
      if (clues <= target) break;
      const j = 80 - i, a = puz[i], b = puz[j];
      puz[i] = 0; puz[j] = 0;
      let ok = solve(puz, 2, false, variant).count === 1;
      if (ok && cfg.logic) ok = logicSolve(puz, cfg.logic, variant);
      if (ok) clues -= (i === j ? 1 : 2); else { puz[i] = a; puz[j] = b; }
    }
    const result = { puzzle: puz, solution: sol, clues };
    if (!fallback) fallback = result;
    if (cfg.notBy && logicSolve(puz, cfg.notBy, variant)) continue; // zu leicht
    if (cfg.maxBy && !logicSolve(puz, cfg.maxBy, variant)) continue; // zu schwer
    return result;
  }
  return fallback;
}
