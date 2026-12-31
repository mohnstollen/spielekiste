// Schafkopf-Regeln: Blatt, Trümpfe, Augen, Bedienen, Rufsau, Abrechnung und einfache Mitspieler.
// Eine Karte ist ein Kürzel aus Farbe (E G H S) und Rang (A = Sau, Z = 10, K, O, U, 9, 8, 7), z. B. 'EO' = Eichel-Ober.
// Eine Spielart ist { t: 'sau', call: 'G' } (Sauspiel, call = gerufene Farbe), { t: 'wenz' }, { t: 'solo', suit: 'S' } oder { t: 'ramsch' }.
export const SUITS = ['E', 'G', 'H', 'S'];                              // in der Rangfolge der Ober und Unter
export const RANKS = ['A', 'Z', 'K', 'O', 'U', '9', '8', '7'];          // in der Rangfolge innerhalb einer Farbe
export const SUIT_NAME = { E: 'Eichel', G: 'Gras', H: 'Herz', S: 'Schellen' };
export const RANK_NAME = { A: 'Sau', Z: '10', K: 'König', O: 'Ober', U: 'Unter', 9: '9', 8: '8', 7: '7' };
export const POINTS = { A: 11, Z: 10, K: 4, O: 3, U: 2, 9: 0, 8: 0, 7: 0 };
export const CALL_NAME = { E: 'die Alte', G: 'die Blaue', S: 'die Kugel' };   // Rufnamen der Säue
export const SAU = { t: 'sau' };
export const DECK = SUITS.flatMap(s => RANKS.map(r => s + r));

export const suit = c => c[0];
export const rank = c => c[1];
export const points = c => POINTS[c[1]];
export const sum = cards => cards.reduce((a, c) => a + points(c), 0);
export const name = c => `${SUIT_NAME[c[0]]}-${RANK_NAME[c[1]]}`;
const masc = c => 'KOU'.includes(c[1]);
export const the = c => (masc(c) ? 'der ' : 'die ') + name(c);          // Nominativ
export const theA = c => (masc(c) ? 'den ' : 'die ') + name(c);         // Akkusativ
export const cap = t => t[0].toUpperCase() + t.slice(1);

export const trumpSuit = g => g.t === 'sau' || g.t === 'ramsch' ? 'H' : g.t === 'solo' ? g.suit : null;
export const isTrump = (c, g = SAU) => c[1] === 'U' || (c[1] === 'O' && g.t !== 'wenz') || c[0] === trumpSuit(g);
// Farbe, die bedient werden muss: 'T' für Trumpf, sonst E/G/H/S
export const follow = (c, g = SAU) => isTrump(c, g) ? 'T' : c[0];
// Stärke im Stich: Trumpf > angespielte Farbe > alles andere (0)
export function power(c, lead, g = SAU) {
  const inSuit = 8 - RANKS.indexOf(c[1]);
  if (isTrump(c, g)) {
    if (c[1] === 'O' && g.t !== 'wenz') return 204 - SUITS.indexOf(c[0]);
    if (c[1] === 'U') return 154 - SUITS.indexOf(c[0]);
    return 100 + inSuit;
  }
  return c[0] === lead ? inSuit : 0;
}
export const winnerIdx = (cards, g = SAU) => {
  const lead = follow(cards[0], g);
  return cards.reduce((b, c, i) => power(c, lead, g) > power(cards[b], lead, g) ? i : b, 0);
};
// Stärkste Karte zuerst: Trümpfe, dann die Farben
export const sortHand = (cards, g = SAU) => {
  const v = c => isTrump(c, g) ? 1000 + power(c, 'T', g) : (3 - SUITS.indexOf(c[0])) * 20 + power(c, c[0], g);
  return cards.slice().sort((a, b) => v(b) - v(a));
};
export const allTrumps = (g = SAU) => sortHand(DECK.filter(c => isTrump(c, g)), g);

/* ---------- Bedienen ---------- */
// callDone: Die Rufsau wurde schon gesucht oder ist davongelaufen – dann gilt sie als normale Karte.
export function legal(hand, lead, g = SAU, callDone = false) {
  const sau = g.call && !callDone && hand.includes(g.call + 'A') ? g.call + 'A' : null;
  if (!lead) {
    if (!sau) return hand.slice();
    const inCall = hand.filter(c => follow(c, g) === g.call);
    return inCall.length >= 4 ? hand.slice() : hand.filter(c => c === sau || !inCall.includes(c));
  }
  const f = follow(lead, g), same = hand.filter(c => follow(c, g) === f);
  if (same.length) return sau && f === g.call ? [sau] : same;
  return sau && hand.length > 1 ? hand.filter(c => c !== sau) : hand.slice();
}
export function explainIllegal(hand, c, lead, g = SAU, callDone = false) {
  if (legal(hand, lead, g, callDone).includes(c)) return null;
  const sau = g.call && g.call + 'A';
  if (!lead) return `Du hast die Rufsau. Aus ihrer Farbe darfst du nur die Sau selbst anspielen – außer du hast vier oder mehr Karten davon.`;
  const f = follow(lead, g);
  if (f === g.call && !callDone && hand.includes(sau)) return `Die Rufsau wird gesucht: Du musst ${theA(sau)} zugeben.`;
  if (c === sau && !hand.some(x => follow(x, g) === f)) return 'Die Rufsau darfst du nicht abwerfen, solange sie nicht gesucht wurde.';
  if (f === 'T') return `Trumpf ist angespielt, und du hast noch Trumpf. ${cap(the(c))} ist keiner.`;
  return `${SUIT_NAME[f]} ist angespielt, und du hast noch ${SUIT_NAME[f]}.` +
    (c[0] === f ? ` ${cap(the(c))} ist aber Trumpf und zählt nicht als ${SUIT_NAME[f]}.` : ' Du musst bedienen.');
}

/* ---------- Rufen ---------- */
// Grund, warum eine Sau nicht gerufen werden darf (null = erlaubt)
export function callProblem(hand, s) {
  if (s === 'H') return 'Die Herz-Sau ist Trumpf und kann nicht gerufen werden.';
  if (hand.includes(s + 'A')) return `Die ${SUIT_NAME[s]}-Sau hast du selbst.`;
  if (!hand.some(c => follow(c) === s)) return `Du hast keine ${SUIT_NAME[s]}-Karte. Ober und Unter zählen nicht, sie sind Trumpf.`;
  return null;
}
export const callable = hand => ['E', 'G', 'S'].filter(s => !callProblem(hand, s));
// Faustregel: mindestens fünf Trümpfe mit guten Obern/Untern oder sechs Trümpfe
export function goodSauspiel(hand) {
  const t = hand.filter(c => isTrump(c)).length, ob = hand.filter(c => c[1] === 'O').length, ou = ob + hand.filter(c => c[1] === 'U').length;
  return callable(hand).length > 0 && ob > 0 && ((t >= 5 && ou >= 3) || (t >= 6 && ou >= 2));
}
export function bestCall(hand) {   // am liebsten die Farbe mit den wenigsten Karten und ohne eigene Zehn
  const cost = s => hand.filter(c => follow(c) === s).length * 2 + (hand.includes(s + 'Z') ? 1 : 0);
  return callable(hand).sort((a, b) => cost(a) - cost(b))[0];
}

/* ---------- Wenz und Solo ---------- */
export const RANG = { sau: 1, wenz: 2, solo: 3 };                        // höheres Spiel sticht niedrigeres
export const gameName = g => g.t === 'ramsch' ? 'Ramsch' : g.t === 'sau' ? `Sauspiel auf ${CALL_NAME[g.call]}` : g.t === 'wenz' ? 'Wenz' : `${SUIT_NAME[g.suit]}-Solo`;
// Farbkarten, die nur noch durch Trumpf verloren gehen können: eigene Sau, dann 10, König … ohne Lücke
export function masters(hand, g) {
  const order = RANKS.filter(r => r !== 'U' && (r !== 'O' || g.t === 'wenz'));
  return SUITS.filter(s => s !== trumpSuit(g)).flatMap(s => {
    const gap = order.findIndex(r => !hand.includes(s + r));
    return order.slice(0, gap < 0 ? order.length : gap).map(r => s + r);
  });
}
// Faustregel Wenz: mindestens zwei Unter und höchstens drei Karten, die weder Trumpf noch hoch sind
export function goodWenz(hand) {
  const g = { t: 'wenz' }, u = hand.filter(c => c[1] === 'U').length, m = masters(hand, g).length;
  return u >= 2 && u + m >= (u === 2 && !hand.includes('EU') ? 6 : 5);
}
// Trumpffarbe mit den meisten Trümpfen, bei Gleichstand mit den meisten hohen Farbkarten
export function bestSoloSuit(hand) {
  const v = s => { const g = { t: 'solo', suit: s }; return hand.filter(c => isTrump(c, g)).length * 10 + masters(hand, g).length; };
  return SUITS.slice().sort((a, b) => v(b) - v(a))[0];
}
// Faustregel Solo: mindestens sechs Trümpfe mit zwei Obern, dazu höchstens eine schwache Farbkarte
export function goodSolo(hand) {
  const g = { t: 'solo', suit: bestSoloSuit(hand) }, t = hand.filter(c => isTrump(c, g)).length;
  const ob = hand.filter(c => c[1] === 'O').length, ou = ob + hand.filter(c => c[1] === 'U').length;
  return t >= 6 && ob >= 2 && ou >= 3 && t + masters(hand, g).length >= 7;
}
// Höchstes Spiel, für das das Blatt reicht (oder null)
export function bestGame(hand, wenz = true) {
  if (goodSolo(hand)) return { t: 'solo', suit: bestSoloSuit(hand) };
  if (wenz && goodWenz(hand)) return { t: 'wenz' };
  return goodSauspiel(hand) ? { t: 'sau', call: bestCall(hand) } : null;
}

/* ---------- Abrechnung ---------- */
// Laufende: ununterbrochene Reihe der höchsten Trümpfe in der Hand einer Partei
export function runners(cards, g) {
  const t = allTrumps(g), own = cards.includes(t[0]);
  let n = 0;
  while (n < t.length && cards.includes(t[n]) === own) n++;
  return n >= (g.t === 'wenz' ? 2 : 3) ? n : 0;
}
// Beträge in Cent; schneider, schwarz und run (je Laufender) kommen zum Grundbetrag dazu
export const TARIF = { sau: 20, wenz: 50, solo: 50, ramsch: 20, schneider: 10, schwarz: 10, run: 10 };
// pts/tricks der Spielerpartei. 61 Augen zum Sieg, Schneider ab 91 bzw. bis 30, Schwarz ohne Stich.
// items: Einzelposten [Text, Betrag]; mult: Faktor durch Kontra, Re oder eine Doppelrunde
export function settle(pts, tricks, g = SAU, run = 0, T = TARIF, mult = 1) {
  const won = pts >= 61, schneider = pts >= 91 || pts <= 30, schwarz = tricks === 8 || tricks === 0;
  const items = [[g.t === 'sau' ? 'Sauspiel' : gameName(g), T[g.t]], schneider && ['Schneider', T.schneider], schwarz && ['Schwarz', T.schwarz],
    run && [`${run} Laufende`, run * T.run]].filter(x => x && x[1]);
  return { won, schneider, schwarz, run, items, mult, value: items.reduce((a, x) => a + x[1], 0) * mult };
}

/* ---------- Spielstand ---------- */
// Plätze: 0 = Du, dann im Uhrzeigersinn 1 (links), 2 (gegenüber), 3 (rechts)
export const next = p => (p + 1) % 4;
export function newRound(hands, vorhand) {
  return { hands: hands.map(h => h.slice()), dealt: hands.map(h => h.slice()), g: null, player: -1, partner: -1, known: false, callDone: false,
    vorhand, turn: vorhand, trick: [], seen: [], pts: [0, 0, 0, 0], tricks: [0, 0, 0, 0], ledSuits: [],
    double: 1, kontra: false, re: false };
}
// Bei Wenz und Solo gibt es keinen Partner (−1), und die Parteien stehen sofort fest
export function announce(st, player, g) {
  st.g = g; st.player = player;
  st.partner = g.call ? st.hands.findIndex(h => h.includes(g.call + 'A')) : -1;
  if (!g.call) { st.known = true; st.callDone = true; }
}
export const team = st => [st.player, st.partner].filter(p => p >= 0);
export const legalNow = (st, p = st.turn) => legal(st.hands[p], st.trick.length ? st.trick[0].c : null, st.g, st.callDone);
// Karte ausspielen; liefert den fertigen Stich { winner, cards, points } oder null
export function play(st, c) {
  const p = st.turn, sau = st.g.call ? st.g.call + 'A' : null;
  if (!st.trick.length) {
    const f = follow(c, st.g);
    st.ledSuits.push(f);
    if (f === st.g.call && c !== sau && !st.callDone && st.hands[p].includes(sau)) { st.callDone = true; st.known = true; st.ran = true; }
  }
  st.hands[p] = st.hands[p].filter(x => x !== c);
  st.trick.push({ p, c }); st.seen.push(c);
  if (c === sau) { st.known = true; st.callDone = true; }
  if (st.trick.length < 4) { st.turn = next(p); return null; }
  const cards = st.trick.map(x => x.c), winner = st.trick[winnerIdx(cards, st.g)].p, points = sum(cards);
  st.pts[winner] += points; st.tricks[winner]++;
  st.trick = []; st.turn = winner;
  return { winner, cards, points };
}
export const over = st => st.hands.every(h => !h.length);
export const multOf = st => (st.double || 1) * (st.kontra ? 2 : 1) * (st.re ? 2 : 1);
// Ramsch: Es verliert, wer die meisten Augen hat (bei Gleichstand: mehr Stiche, sonst alle Gleichen).
// Wer alle acht Stiche macht, hat einen Durchmarsch und gewinnt gegen alle.
function ramschResult(st, T) {
  const all = [0, 1, 2, 3], march = st.tricks.indexOf(8), mult = multOf(st), base = { ramsch: true, march, mult, items: [['Ramsch', T.ramsch]], value: T.ramsch * mult };
  if (march >= 0) return { ...base, losers: all.filter(p => p !== march), pts: 120 };
  const max = Math.max(...st.pts), top = all.filter(p => st.pts[p] === max), most = Math.max(...top.map(p => st.tricks[p]));
  return { ...base, losers: top.filter(p => st.tricks[p] === most), pts: max };
}
export function result(st, T = TARIF) {
  if (st.g.t === 'ramsch') return ramschResult(st, T);
  const own = team(st), add = a => own.reduce((s, p) => s + a[p], 0);
  const cards = own.flatMap(p => st.dealt[p]), pts = add(st.pts);
  return { pts, ...settle(pts, add(st.tricks), st.g, runners(cards, st.g), T, multOf(st)) };
}

// Was jeder Platz bekommt (+) oder zahlt (−). Der Alleinspieler rechnet mit allen drei Gegnern ab.
export function payout(st, r) {
  if (r.ramsch) return [0, 1, 2, 3].map(p => r.losers.includes(p) ? -r.value * (4 - r.losers.length) : r.value * r.losers.length);
  const own = team(st), v = r.won ? r.value : -r.value;
  return [0, 1, 2, 3].map(p => own.includes(p) ? v * (own.length === 1 ? 3 : 1) : -v);
}

/* ---------- Kontra und Re ---------- */
const strength = (h, g) => ({ t: h.filter(c => isTrump(c, g)).length, ob: h.filter(c => c[1] === 'O').length, u: h.filter(c => c[1] === 'U').length, m: masters(h, g).length });
// Lohnt sich für einen Gegner des Spielers ein Kontra? Nur mit deutlich überdurchschnittlichem Blatt.
export function wantsKontra(st, p) {
  const { t, ob, u, m } = strength(st.hands[p], st.g);
  if (st.g.t === 'wenz') return u >= 2 && m >= 2;
  if (st.g.t === 'solo') return t >= 4 && ob >= 2 && ob + u >= 3 && m >= 1;
  return t >= 6 && ob >= 2 && ob + u >= 4;
}
export function wantsRe(st) {
  const { t, ob, u, m } = strength(st.hands[st.player], st.g);
  if (st.g.t === 'wenz') return u >= 3 && u + m >= 6;
  return st.g.t === 'solo' ? t >= 7 && ob >= 3 : t >= 6 && ob >= 3 && ob + u >= 4;
}

/* ---------- Einfache Mitspieler ---------- */
// true = Freund, false = Gegner, null = noch unbekannt – nur aus dem, was `me` wissen kann
export function friend(st, me, o) {
  if (me === o) return true;
  if (me === st.player) return st.known ? o === st.partner : null;
  if (me === st.partner) return o === st.player;
  if (o === st.player) return false;
  return st.known ? o !== st.partner : null;
}
// Ramsch: jeder für sich, möglichst wenig Augen einsammeln
function chooseRamsch(st, me) {
  const { g } = st, L = legalNow(st, me), lead = st.trick.length ? follow(st.trick[0].c, g) : null, pv = c => power(c, lead || follow(c, g), g);
  const best = f => L.slice().sort((a, b) => f(b) - f(a))[0];
  if (L.length === 1) return { card: L[0], why: st.hands[me].length === 1 ? 'die letzte Karte' : 'nur diese Karte ist erlaubt' };
  if (!lead) return { card: best(c => -pv(c) - points(c) * 3), why: 'eine kleine Karte – den Stich soll ein anderer bekommen' };
  const cards = st.trick.map(x => x.c), top = power(cards[winnerIdx(cards, g)], lead, g), under = L.filter(c => pv(c) < top);
  if (under.length) {
    const card = under.sort((a, b) => points(b) * 20 + power(b, 'T', g) - points(a) * 20 - power(a, 'T', g))[0];
    return { card, why: points(card) ? 'der Stich geht an einen anderen – also teure Karten loswerden' : 'bleibt unter der höchsten Karte im Stich' };
  }
  if (cards.length === 3) return { card: best(c => pv(c) - points(c) * 20), why: 'der Stich ist nicht zu vermeiden – dann mit wenig Augen und einer hohen Karte' };
  return { card: best(c => -pv(c) - points(c) * 5), why: 'eine möglichst kleine Karte, damit noch jemand übersticht' };
}
// Wählt eine Karte und begründet sie: { card, why }
export function choose(st, me = st.turn) {
  if (st.g.t === 'ramsch') return chooseRamsch(st, me);
  const { g } = st, L = legalNow(st, me), hand = st.hands[me];
  const pw = c => power(c, 'T', g), trump = c => isTrump(c, g);
  const by = (a, f) => a.slice().sort((x, y) => f(x) - f(y))[0];
  const cheap = c => points(c) * 10 + (trump(c) ? 25 + (c[1] === 'O' ? 60 : c[1] === 'U' ? 30 : 0) + pw(c) / 20 : 0);
  const unseen = DECK.filter(c => !st.seen.includes(c) && !hand.includes(c));
  if (L.length === 1) return { card: L[0], why: hand.length === 1 ? 'die letzte Karte' : 'nur diese Karte ist erlaubt' };

  if (!st.trick.length) {
    const T = L.filter(trump).sort((a, b) => pw(b) - pw(a)), party = me === st.player || me === st.partner;
    const outT = unseen.filter(trump);
    const aces = L.filter(c => c[1] === 'A' && !trump(c) && !st.ledSuits.includes(c[0]) && c !== g.call + 'A');
    if (party && T.length && outT.length) {
      if (outT.every(c => pw(c) < pw(T[0]))) return { card: T[0], why: 'der höchste Trumpf, der noch im Spiel ist – er zieht den Gegnern Trumpf heraus' };
      if (me !== st.player || T.length > 2) return { card: by(T, cheap), why: me === st.player && !g.call ? 'der Alleinspieler zieht Trumpf' : 'die Spielerpartei spielt Trumpf an' };
    }
    if (!party && !st.callDone) {
      const search = L.filter(c => follow(c, g) === g.call);
      if (search.length) return { card: by(search, cheap), why: 'sucht die Rufsau, damit alle sehen, wer zusammengehört' };
    }
    // Der Alleinspieler bringt nach dem Trumpfziehen seine hohen Farbkarten heim
    if (me === st.player && !g.call) {
      const high = L.filter(c => !trump(c) && unseen.every(x => x[0] !== c[0] || trump(x) || power(x, c[0], g) < power(c, c[0], g)));
      if (high.length) return { card: by(high, c => -points(c)), why: 'die höchste Karte, die von dieser Farbe noch im Spiel ist' };
    }
    if (aces.length) return { card: aces[0], why: 'eine Sau gleich beim ersten Anspiel der Farbe – da können meist noch alle bedienen' };
    const side = L.filter(c => !trump(c));
    return side.length ? { card: by(side, c => cheap(c) + hand.filter(x => follow(x, g) === c[0]).length), why: 'eine billige Farbkarte' }
      : { card: by(T, cheap), why: 'ein kleiner Trumpf' };
  }

  const cards = st.trick.map(x => x.c), lead = follow(cards[0], g), wi = winnerIdx(cards, g);
  const pv = c => power(c, lead, g), top = pv(cards[wi]), fr = friend(st, me, st.trick[wi].p), last = cards.length === 3;
  const value = sum(cards), wins = L.filter(c => pv(c) > top);
  const safe = c => last || unseen.every(x => pv(x) < pv(c));
  const gain = c => points(c) - (trump(c) ? (c[1] === 'O' ? 12 : c[1] === 'U' ? 7 : 1) : 0);
  if (fr && safe(cards[wi])) {
    const c = by(L, x => -gain(x));
    return { card: c, why: points(c) >= 4 ? 'der Stich gehört der eigenen Partei – also schmieren' : 'der Stich gehört schon der eigenen Partei' };
  }
  if (!fr && wins.length) {
    if (last) {
      const c = by(wins, x => -gain(x));
      if (value + points(c) >= 5) return { card: c, why: 'gewinnt den Stich, ohne mehr Kraft als nötig zu verbrauchen' };
    } else {
      const ace = wins.find(c => c[1] === 'A' && !trump(c) && st.ledSuits.filter(x => x === c[0]).length === 1);
      if (ace) return { card: ace, why: 'die Sau ist die höchste Karte der Farbe' };
      const sure = wins.filter(safe);
      if (value >= 10) return sure.length ? { card: by(sure, pv), why: 'holt den wertvollen Stich sicher' } : { card: by(wins, x => -pv(x)), why: 'versucht, den wertvollen Stich zu holen' };
    }
  }
  return { card: by(L, cheap), why: fr === false && !wins.length ? 'kann nicht gewinnen und gibt möglichst wenig Augen her' : 'gibt möglichst wenig Augen und Kraft her' };
}
