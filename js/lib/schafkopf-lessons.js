// Lehrstoff des Schafkopf-Tutors: Kapitel → Lektionen → Schritte.
// Gemeinsam: groups [{label, cards}] zeigt Karten, trick {lead, cards} einen Stich (lead = Platz, der ausspielt), hand die eigenen Karten,
//   n + gen(k) wiederholt den Schritt n-mal mit neuen Werten, g ist die Spielart (Vorgabe: Sauspiel).
// Schritt-Typen:
//   intro   Erklärung
//   pick    eine Karte antippen (choose: Karten, ok: Karten, wrong(karte) → Begründung)
//   mark    alle passenden Karten markieren und prüfen (choose, ok, wrong)
//   sort    Karten der Reihe nach antippen (choose, ok: richtige Reihenfolge, wrong)
//   winner  Karte antippen, die den Stich gewinnt
//   quiz    Auswahlfrage (options, answer: Index, explain)
//   play    ganze Runde (role: 'watch' zuschauen, 'player' eigenes Spiel (game), 'against' gegen einen Alleinspieler,
//           'free' mit Ansagen; all: auch Wenz und Solo)
import * as C from './schafkopf-core.js';
import { suitSVG } from './schafkopf-cards.js';
import { shuffle } from './util.js';

const SEAT = ['Du', 'Resi', 'Sepp', 'Kare'];
export { SEAT as SEATS };
const rnd = n => Math.floor(Math.random() * n);
const any = a => a[rnd(a.length)];
const deal = n => shuffle(C.DECK.slice()).slice(0, n);
const sg = s => `${suitSVG(s)} <b>${C.SUIT_NAME[s]}</b>`;
const until = (make, ok) => { for (;;) { const x = make(); if (ok(x)) return x; } };
const ofSuit = s => C.RANKS.map(r => s + r);
const plain = ['A', 'Z', 'K', '9', '8', '7'];
const WENZ = { t: 'wenz' }, SOLO = s => ({ t: 'solo', suit: s });

/* ---------- Begründungen ---------- */
export function whyWins(cards, g = C.SAU) {
  const w = cards[C.winnerIdx(cards, g)], lead = C.follow(cards[0], g), trumps = cards.filter(c => C.isTrump(c, g)).length;
  if (lead === 'T') return `${C.cap(C.the(w))} ist der höchste Trumpf im Stich.`;
  if (trumps === 1) return `${C.cap(C.the(w))} ist Trumpf und sticht alle Farbkarten.`;
  if (trumps) return `Es liegt mehr als ein Trumpf im Stich – der höchste ist ${C.the(w)}.`;
  return `Kein Trumpf im Stich: Es gewinnt die höchste Karte der angespielten Farbe ${C.SUIT_NAME[lead]}, also ${C.the(w)}.`;
}
export const notWinner = (c, cards, g = C.SAU) => {
  const lead = C.follow(cards[0], g);
  if (lead !== 'T' && !C.isTrump(c, g) && c[0] !== lead) return `${C.cap(C.the(c))} kann nicht gewinnen: Angespielt wurde ${C.SUIT_NAME[lead]}, und Trumpf ist das auch nicht.`;
  return `Es gibt eine Karte im Stich, die ${C.theA(c)} schlägt.`;
};
const trumpWhy = g => c => {
  if (C.isTrump(c, g)) return `${C.cap(C.the(c))} ist Trumpf.`;
  return `${C.cap(C.the(c))} ist kein Trumpf.`;
};
const stronger = (a, b) => C.power(a, 'T') > C.power(b, 'T') ? a : b;
function whyStronger(a, b) {
  const w = stronger(a, b), l = w === a ? b : a;
  if (w[1] === l[1]) return `Bei gleichem Rang zählt die Farbe: Eichel vor Gras vor Herz vor Schellen. Also gewinnt ${C.the(w)}.`;
  if (w[1] === 'O') return `Ober stehen über allen anderen Trümpfen.`;
  if (w[1] === 'U') return `Unter kommen gleich nach den Obern – vor allen Herzkarten.`;
  return `Unter den Herzkarten gilt: Sau, 10, König, 9, 8, 7.`;
}
const augen = n => `${n} ${n === 1 ? 'Auge' : 'Augen'}`;
const sumText = cards => `${cards.map(c => C.points(c)).join(' + ')} = ${C.sum(cards)}`;
// Vier Antworten rund um die richtige Zahl
function numbers(right) {
  const o = until(() => new Set([right, ...Array.from({ length: 6 }, () => right + any([-11, -10, -4, -3, -2, 1, 2, 4, 7, 10]))].filter(x => x >= 0)), s => s.size >= 4);
  const list = [right, ...[...o].filter(x => x !== right).slice(0, 3)].sort((a, b) => a - b);
  return { options: list.map(augen), answer: list.indexOf(right) };
}

/* ---------- Tabellen ---------- */
const table = rows => `<table class="cs-values">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
const POINT_TABLE = table([['Sau', 11], ['10', 10], ['König', 4], ['Ober', 3], ['Unter', 2], ['9, 8, 7', 0]]);

/* ---------- Übungen mit Zufall ---------- */
const trickGen = (kind, g = C.SAU) => () => {
  const lead = rnd(4);
  const cards = until(() => deal(4), c => {
    const t = c.filter(x => C.isTrump(x, g)).length, f = C.follow(c[0], g);
    if (kind === 'farbe') return !t && c.filter(x => x[0] === f).length >= 2;
    if (kind === 'trumpf') return f === 'T' && t >= 2;
    return f !== 'T' && t >= 1 && t <= 2;
  });
  return { g, trick: { lead, cards } };
};
const legalGen = (g = C.SAU) => {
  const c = until(() => { const d = deal(8); return { lead: d[0], hand: C.sortHand(d.slice(1), g) }; },
    x => { const n = C.legal(x.hand, x.lead, g).length; return n < 7 || Math.random() < 0.12; });
  return { trick: { lead: 3, cards: [c.lead] }, hand: c.hand, choose: 'hand', ok: C.legal(c.hand, c.lead, g),
    wrong: x => C.explainIllegal(c.hand, x, c.lead, g) || `${C.cap(C.theA(x))} darfst du spielen.` };
};
const callGen = () => {
  const hand = until(() => C.sortHand(deal(8)), h => { const n = C.callable(h).length; return n >= 1 && n <= 2; });
  return { hand, choose: C.SUITS.map(s => s + 'A'), chooseLabel: 'Welche Sau darfst du rufen?', ok: C.callable(hand).map(s => s + 'A'),
    wrong: c => C.callProblem(hand, c[0]) || `Die ${C.SUIT_NAME[c[0]]}-Sau darfst du rufen: Du hast sie nicht, aber eine andere Karte dieser Farbe.` };
};
// Beste Trumpffarbe fürs Solo – nur Blätter, bei denen eine Farbe klar vorn liegt
const soloSuitGen = () => {
  const n = (h, s) => h.filter(c => C.isTrump(c, SOLO(s))).length;
  const hand = until(() => C.sortHand(deal(8)), h => { const [a, b] = C.SUITS.map(s => n(h, s)).sort((x, y) => y - x); return C.goodSolo(h) && a > b; });
  const best = C.bestSoloSuit(hand);
  return { hand, options: C.SUITS.map(s => C.SUIT_NAME[s]), answer: C.SUITS.indexOf(best),
    explain: `Mit ${C.SUIT_NAME[best]} sind es ${n(hand, best)} Trümpfe: ${C.sortHand(hand.filter(c => C.isTrump(c, SOLO(best))), SOLO(best)).map(C.name).join(', ')}.` };
};
const RESULTS = ['Die Spielerpartei gewinnt', 'Die Spielerpartei gewinnt mit Schneider', 'Die Gegenpartei gewinnt', 'Die Gegenpartei gewinnt mit Schneider'];
const settleGen = list => k => {
  const p = any(list[k % list.length]), r = C.settle(p, 4);
  return { prompt: `Die Spielerpartei hat <b class="cs-big">${p}</b> Augen, die Gegenpartei <b>${120 - p}</b>. Wer gewinnt?`,
    options: RESULTS, answer: (r.won ? 0 : 2) + (r.schneider ? 1 : 0),
    explain: r.won ? (r.schneider ? 'Ab 91 Augen sind die Gegner Schneider.' : '61 bis 90 Augen: gewonnen, aber die Gegner sind mit mindestens 30 Augen aus dem Schneider.')
      : (r.schneider ? 'Mit höchstens 30 Augen ist die Spielerpartei Schneider.' : `Die Spielerpartei braucht 61 Augen${p === 60 ? ' – 60 reichen nicht!' : '.'} Mit mehr als 30 ist sie wenigstens aus dem Schneider.`) };
};

/* ================================================================ */
export const CHAPTERS = [
{
  id: 'karten', title: 'Die Karten', desc: 'Das bayerische Blatt: vier Farben, acht Ränge und was jede Karte zählt.',
  lessons: [
    { id: 'farben', title: 'Vier Farben', desc: 'Eichel, Gras, Herz und Schellen.', steps: [
      { type: 'intro', groups: [{ label: 'Von jeder Farbe eine Karte', cards: ['E7', 'G7', 'H7', 'S7'] }],
        text: `Schafkopf spielt man zu viert mit dem <b>bayerischen Blatt</b>: 32 Karten in vier Farben. Sie heißen ${sg('E')}, ${sg('G')}, ${sg('H')} und ${sg('S')}.` },
      { type: 'intro', text: `Kennst du französische Karten? Dann hilft dir dieser Vergleich:${table([[sg('E'), '♣ Kreuz'], [sg('G'), '♠ Pik'], [sg('H'), '♥ Herz'], [sg('S'), '♦ Karo']])}
        Diese Reihenfolge – <b>Eichel, Gras, Herz, Schellen</b> – brauchst du später noch oft. Präg sie dir ein!` },
      { type: 'pick', n: 6, quick: true, gen(k) {
        const s = C.SUITS[(k * 3 + 1) % 4], r = any(plain);
        return { choose: shuffle(C.SUITS.map(x => x + r)), ok: [s + r], prompt: `Tippe auf die <b class="cs-big">${C.SUIT_NAME[s]}</b>-Karte.`, wrong: c => `Das ist ${C.SUIT_NAME[c[0]]}.` };
      } },
      { type: 'quiz', prompt: 'Wie lautet die Reihenfolge der Farben?', options: ['Herz, Eichel, Gras, Schellen', 'Eichel, Gras, Herz, Schellen', 'Eichel, Herz, Gras, Schellen'], answer: 1,
        explain: 'Eichel, Gras, Herz, Schellen – von oben nach unten.' }
    ] },
    { id: 'bilder', title: 'Ober, Unter, König und Sau', desc: 'Acht Ränge je Farbe – und wie man die Bilder erkennt.', steps: [
      { type: 'intro', groups: [{ label: 'Alle acht Karten einer Farbe', cards: ofSuit('G') }],
        text: 'Jede Farbe hat acht Karten: <b>Sau</b> (A), <b>10</b>, <b>König</b> (K), <b>Ober</b> (O), <b>Unter</b> (U), <b>9</b>, <b>8</b> und <b>7</b>. Die Sau ist das Ass – in Bayern sagt aber niemand Ass.' },
      { type: 'intro', groups: [{ label: 'Ober', cards: ['EO', 'SO'] }, { label: 'Unter', cards: ['EU', 'SU'] }],
        text: 'Ober und Unter unterscheidest du am Farbzeichen: Beim <b>Ober</b> steht es <b>oben</b>, beim <b>Unter</b> steht es <b>unten</b>. Der Ober entspricht der Dame, der Unter dem Buben.' },
      { type: 'pick', n: 5, quick: true, gen(k) {
        const r = k % 2 ? 'O' : 'U', s = any(C.SUITS);
        return { choose: shuffle([s + 'O', s + 'U', s + 'K', s + 'A']), ok: [s + r], prompt: `Tippe auf den <b class="cs-big">${C.name(s + r)}</b>.`,
          wrong: c => `Das ist ${C.the(c)}. Beim ${C.RANK_NAME[r]} steht das Farbzeichen ${r === 'O' ? 'oben' : 'unten'}.` };
      } },
      { type: 'pick', n: 5, quick: true, gen() {
        const cards = deal(8), c = cards[0];
        return { choose: shuffle(cards), ok: [c], prompt: `Finde ${C.theA(c).replace(C.name(c), `<b class="cs-big">${C.name(c)}</b>`)}.`, wrong: x => `Das ist ${C.the(x)}.` };
      } },
      { type: 'quiz', prompt: 'Wie viele Karten hat das ganze Blatt?', options: ['24', '32', '36', '52'], answer: 1, explain: '4 Farben × 8 Karten = 32. (Bei der „kurzen Karte“ lässt man 7er und 8er weg, dann sind es 24.)' }
    ] },
    { id: 'augen', title: 'Was die Karten zählen', desc: 'Augen: die Punkte auf den Karten.', steps: [
      { type: 'intro', groups: [{ label: 'Augen einer Farbe', cards: ofSuit('E'), values: true }],
        text: `Beim Schafkopf sammelst du nicht Stiche, sondern <b>Augen</b>. So viel zählt jede Karte – egal in welcher Farbe:${POINT_TABLE}` },
      { type: 'intro', groups: [{ label: 'Stark, aber wenig wert', cards: ['EO', 'GU'], values: true }, { label: 'Viel wert, aber leicht zu verlieren', cards: ['GZ', 'SA'], values: true }],
        text: '<b>Wert und Stärke sind zweierlei!</b> Ober und Unter sind die stärksten Karten im Spiel, zählen aber nur 3 und 2 Augen. Säue und Zehner bringen die Augen – die musst du nach Hause bringen.' },
      { type: 'pick', n: 5, quick: true, gen() {
        const [a, b] = until(() => deal(2), ([x, y]) => C.points(x) !== C.points(y)), w = C.points(a) > C.points(b) ? a : b;
        return { choose: [a, b], ok: [w], prompt: 'Welche Karte zählt <b>mehr Augen</b>?', wrong: c => `${C.cap(C.the(c))} zählt ${C.points(c)}, ${C.the(w)} zählt ${C.points(w)}.` };
      } },
      { type: 'sort', prompt: 'Tippe die Karten der Reihe nach an – die mit den <b>meisten Augen zuerst</b>.', choose: ['EU', 'GA', 'SK', 'HZ', 'EO', 'G9'], ok: ['GA', 'HZ', 'SK', 'EO', 'EU', 'G9'],
        wrong: c => `${C.cap(C.the(c))} zählt ${augen(C.points(c))}. Es gibt noch eine Karte, die mehr zählt.`, hint: 'Sau 11, 10 zählt 10, König 4, Ober 3, Unter 2.' },
      { type: 'quiz', prompt: 'Welche Karten zählen gar nichts?', options: ['Ober und Unter', '7, 8 und 9', 'Nur die 7'], answer: 1, explain: '7, 8 und 9 zählen 0 Augen. Man nennt sie auch „Spatzen“ oder „Nichtser“.' }
    ] },
    { id: 'zaehlen', title: 'Augen zählen', desc: '120 im Ganzen, 61 zum Gewinnen.', steps: [
      { type: 'intro', groups: [{ label: 'Eine Farbe: 11 + 10 + 4 + 3 + 2 = 30', cards: ofSuit('H'), values: true }],
        text: 'Jede Farbe hat 30 Augen, alle vier zusammen haben <b>120</b>. Die Partei, die das Spiel angesagt hat, braucht mehr als die Hälfte: <b>61 Augen</b>.' },
      { type: 'quiz', n: 6, gen(k) {
        const cards = until(() => deal(k < 2 ? 3 : 4), c => C.sum(c) >= 5);
        return { groups: [{ cards }], prompt: 'Wie viele Augen sind das?', explain: sumText(cards), ...numbers(C.sum(cards)) };
      } },
      { type: 'quiz', prompt: 'Deine Partei hat das Spiel angesagt und <b>60 Augen</b> gesammelt. Gewonnen?', options: ['Ja', 'Nein'], answer: 1,
        explain: 'Nein – 60 zu 60 reicht nur den Gegnern. Wer ansagt, braucht 61.' }
    ] }
  ]
},
{
  id: 'trumpf', title: 'Trumpf und Farben', desc: 'Welche Karten Trumpf sind und welche Karte welche schlägt.',
  lessons: [
    { id: 'was', title: 'Die 14 Trümpfe', desc: 'Alle Ober, alle Unter und Herz.', steps: [
      { type: 'intro', groups: [{ label: 'Die vier Ober', cards: C.SUITS.map(s => s + 'O') }, { label: 'Die vier Unter', cards: C.SUITS.map(s => s + 'U') }, { label: 'Die übrigen Herzkarten', cards: plain.map(r => 'H' + r) }],
        text: '<b>Trümpfe</b> stechen alle anderen Karten. Im normalen Spiel sind das <b>alle Ober, alle Unter und alle Herzkarten</b> – zusammen 14 Stück, also fast das halbe Blatt.' },
      { type: 'mark', n: 3, gen() {
        const hand = until(() => deal(8), h => { const t = h.filter(c => C.isTrump(c)).length; return t >= 3 && t <= 6; });
        return { choose: hand, ok: hand.filter(c => C.isTrump(c)), prompt: 'Markiere alle <b>Trümpfe</b>.', wrong: trumpWhy(C.SAU), hint: 'Alle Ober, alle Unter – egal welche Farbe – und alles mit Herz.' };
      } },
      { type: 'quiz', groups: [{ cards: ['GO'] }], prompt: 'Zählt der Gras-Ober beim Spielen zur Farbe Gras?', options: ['Ja, er zeigt ja Gras', 'Nein, er ist nur Trumpf'], answer: 1,
        explain: 'Ober und Unter gehören <b>nur</b> zum Trumpf. Das ist der häufigste Anfängerfehler!' },
      { type: 'quiz', prompt: 'Wie viele Trümpfe gibt es im normalen Spiel?', options: ['8', '12', '14', '16'], answer: 2, explain: '4 Ober + 4 Unter + 6 weitere Herzkarten = 14.' }
    ] },
    { id: 'reihe', title: 'Rangfolge der Trümpfe', desc: 'Vom Eichel-Ober bis zur Herz-7.', steps: [
      { type: 'intro', groups: [{ label: 'Vom stärksten zum schwächsten Trumpf', cards: C.allTrumps() }],
        text: 'Zuerst kommen die <b>Ober</b>, dann die <b>Unter</b>, dann <b>Herz</b>. Bei Obern und Untern entscheidet die Farbe: Eichel, Gras, Herz, Schellen. Der höchste Trumpf ist der Eichel-Ober, genannt <b>„der Alte“</b>.' },
      { type: 'sort', prompt: 'Tippe die vier <b>Ober</b> an – der stärkste zuerst.', choose: ['HO', 'EO', 'SO', 'GO'], ok: ['EO', 'GO', 'HO', 'SO'], wrong: () => 'Denk an die Reihenfolge der Farben: Eichel, Gras, Herz, Schellen.', hint: 'Eichel, Gras, Herz, Schellen.' },
      { type: 'pick', n: 6, quick: true, gen() {
        const [a, b] = until(() => deal(2), x => x.every(c => C.isTrump(c)));
        return { choose: [a, b], ok: [stronger(a, b)], prompt: 'Welcher Trumpf ist <b>stärker</b>?', wrong: () => whyStronger(a, b) };
      } },
      { type: 'sort', n: 2, gen() {
        const cards = until(() => deal(5), x => x.every(c => C.isTrump(c)) && x.some(c => c[1] === 'O') && x.some(c => c[1] === 'U') && x.some(c => !'OU'.includes(c[1])));
        return { choose: cards, ok: C.sortHand(cards), prompt: 'Tippe die Trümpfe der Reihe nach an – der <b>stärkste zuerst</b>.', wrong: c => `Es gibt noch einen stärkeren Trumpf als ${C.theA(c)}.`, hint: 'Erst alle Ober, dann alle Unter, dann Herz: Sau, 10, König, 9, 8, 7.' };
      } },
      { type: 'quiz', groups: [{ cards: ['HA', 'SU'] }], prompt: 'Welche Karte ist stärker: Herz-Sau oder Schellen-Unter?', options: ['Herz-Sau', 'Schellen-Unter'], answer: 1, explain: 'Auch der kleinste Unter schlägt die Herz-Sau. Eine Herz-Sau kannst du also leicht verlieren!' }
    ] },
    { id: 'farben', title: 'Die drei Farben', desc: 'Eichel, Gras und Schellen ohne Ober und Unter.', steps: [
      { type: 'intro', groups: ['E', 'G', 'S'].map(s => ({ label: C.SUIT_NAME[s], cards: plain.map(r => s + r) })),
        text: 'Was kein Trumpf ist, heißt <b>Farbe</b>. Eichel, Gras und Schellen haben hier nur noch je sechs Karten. Rangfolge: <b>Sau, 10, König, 9, 8, 7</b>. Die drei Farben sind untereinander gleich viel wert.' },
      { type: 'quiz', groups: [{ cards: ['GZ', 'GK'] }], prompt: 'Welche Karte ist stärker?', options: ['Gras-10', 'Gras-König'], answer: 0, explain: 'Die 10 steht direkt hinter der Sau – noch vor dem König.' },
      { type: 'sort', n: 2, gen() {
        const s = any(['E', 'G', 'S']);
        return { choose: shuffle(plain.map(r => s + r)), ok: plain.map(r => s + r), prompt: `Sortiere <b>${C.SUIT_NAME[s]}</b> – die stärkste Karte zuerst.`, wrong: () => 'Es gibt noch eine stärkere Karte.', hint: 'Sau, 10, König, 9, 8, 7.' };
      } },
      { type: 'pick', prompt: 'Welche Karte ist hier die <b>stärkste</b>?', choose: ['EA', 'GA', 'H7', 'SZ'], ok: ['H7'], wrong: c => `${C.cap(C.the(c))} ist nur eine Farbkarte. Such den Trumpf!`, success: 'Richtig – selbst der kleinste Trumpf schlägt jede Sau der anderen Farben.', hint: 'Eine der vier Karten ist Trumpf.' }
    ] }
  ]
},
{
  id: 'stich', title: 'Der Stich', desc: 'Wer gewinnt den Stich, und welche Karte darfst du spielen?',
  lessons: [
    { id: 'gewinnen', title: 'Wem gehört der Stich?', desc: 'Höchster Trumpf oder höchste Karte der Farbe.', steps: [
      { type: 'intro', trick: { lead: 1, cards: ['G9', 'GK', 'GA', 'G7'] },
        text: 'Alle vier legen reihum <b>im Uhrzeigersinn</b> eine Karte: Das ist ein <b>Stich</b>. Die erste Karte (hier von Resi) bestimmt, was verlangt ist. Ohne Trumpf gewinnt die <b>höchste Karte dieser Farbe</b> – hier Kares Gras-Sau.' },
      { type: 'winner', n: 3, gen: trickGen('farbe'), prompt: 'Tippe auf die Karte, die den Stich <b>gewinnt</b>.', hint: 'Nur Karten der angespielten Farbe zählen. Die Karte „1.“ wurde angespielt.' },
      { type: 'intro', trick: { lead: 1, cards: ['GA', 'GZ', 'H7', 'G8'] },
        text: 'Liegt <b>Trumpf</b> im Stich, gewinnt der <b>höchste Trumpf</b>. Hier holt Kare mit der kleinen Herz-7 satte 21 Augen. Das nennt man <b>stechen</b>.' },
      { type: 'winner', n: 5, gen: k => trickGen(k % 2 ? 'trumpf' : 'stechen')(), prompt: 'Wer gewinnt? Tippe auf die Karte.', hint: 'Such zuerst nach Trümpfen: Ober, dann Unter, dann Herz.' }
    ] },
    { id: 'bedienen', title: 'Bedienen', desc: 'Welche Karten darfst du spielen?', steps: [
      { type: 'intro', trick: { lead: 3, cards: ['GK'] }, hand: ['EO', 'GU', 'H9', 'GZ', 'G8', 'SA'], ok: ['GZ', 'G8'], showOk: true,
        text: 'Du musst <b>bedienen</b>: Ist Gras angespielt, musst du Gras spielen, wenn du welches hast. Erlaubt sind hier nur die beiden umrandeten Karten. Der Gras-<b>Unter</b> ist Trumpf und zählt nicht als Gras!' },
      { type: 'intro', trick: { lead: 3, cards: ['H8'] }, hand: ['GU', 'HK', 'EA', 'E9', 'SZ'], ok: ['GU', 'HK'], showOk: true,
        text: 'Ist <b>Trumpf</b> angespielt, musst du irgendeinen Trumpf spielen – Ober, Unter oder Herz. Überstechen musst du nicht.' },
      { type: 'intro', trick: { lead: 3, cards: ['SA'] }, hand: ['HO', 'H7', 'EK', 'G9'], ok: ['HO', 'H7', 'EK', 'G9'], showOk: true,
        text: 'Hast du die verlangte Farbe nicht, bist du <b>frei</b>: Du darfst mit Trumpf stechen oder irgendeine andere Karte abwerfen. Stechen ist <b>kein</b> Zwang.' },
      { type: 'mark', n: 4, gen: () => legalGen(), prompt: 'Kare spielt aus, du bist dran. Markiere <b>alle Karten, die du spielen darfst</b>.', hint: 'Ist die angespielte Karte Trumpf oder Farbe? Hast du davon etwas?' },
      { type: 'quiz', trick: { lead: 3, cards: ['E9'] }, hand: ['EO', 'EU', 'HA', 'S7'], prompt: 'Eichel ist angespielt. Musst du den Eichel-Ober oder Eichel-Unter spielen?', options: ['Ja, es sind Eichelkarten', 'Nein, ich habe keine Eichel und bin frei'], answer: 1,
        explain: 'Ober und Unter sind Trumpf. Du hast also keine Eichel und darfst spielen, was du willst.' }
    ] },
    { id: 'schmieren', title: 'Stechen, schmieren, sparen', desc: 'Welche Karte ist die richtige?', steps: [
      { type: 'pick', trick: { lead: 1, cards: ['GA', 'GZ', 'G7'] }, hand: ['EO', 'SU', 'H7', 'EK', 'S8'], choose: 'hand', ok: ['H7'],
        prompt: 'Alle drei anderen sind hier deine <b>Gegner</b>, und du spielst als Letzter. Im Stich liegen 21 Augen. Welche Karte ist am besten?',
        wrong: c => C.isTrump(c) ? 'Das gewinnt den Stich – aber es geht mit weniger Kraft.' : 'Damit überlässt du den Gegnern 21 Augen!', success: 'Genau: Als Letzter reicht der kleinste Trumpf. Die starken hebst du dir auf.', hint: 'Du hast kein Gras und darfst stechen.' },
      { type: 'pick', trick: { lead: 1, cards: ['GA', 'H9', 'GK'] }, hand: ['GO', 'SU', 'H8', 'E9', 'S7'], choose: 'hand', ok: ['SU'],
        prompt: 'Wieder nur Gegner. Sepp hat schon mit der Herz-9 gestochen. Welche Karte holt den Stich <b>möglichst sparsam</b>?',
        wrong: c => c === 'H8' ? 'Die Herz-8 ist kleiner als die Herz-9.' : c === 'GO' ? 'Der Gras-Ober gewinnt, aber ein kleinerer Trumpf reicht auch.' : 'Damit gibst du den Stich her.', success: 'Richtig, der Schellen-Unter übersticht die Herz-9.', hint: 'Welcher Trumpf ist gerade stark genug?' },
      { type: 'intro', trick: { lead: 1, cards: ['H7', 'EO', 'H9'] }, hand: ['EA', 'E9', 'GK', 'S8'],
        text: 'Gewinnt dein <b>Mitspieler</b> den Stich sicher, gib ihm möglichst viele Augen dazu. Das heißt <b>schmieren</b>. Gewinnen die Gegner, gib so wenig wie möglich her.' },
      { type: 'pick', trick: { lead: 1, cards: ['H7', 'EO', 'H9'] }, hand: ['EA', 'E9', 'GK', 'S8'], choose: 'hand', ok: ['EA'],
        prompt: '<b>Sepp ist dein Mitspieler</b> und hat den Eichel-Ober gelegt. Du hast keinen Trumpf. Was spielst du?', wrong: c => `Das sind nur ${augen(C.points(c))}. Der Stich ist euch sicher – da darf es mehr sein!`, success: 'Schön geschmiert: 11 Augen extra für eure Partei.', hint: 'Nichts schlägt den Eichel-Ober.' },
      { type: 'pick', trick: { lead: 1, cards: ['H7', 'EO', 'H9'] }, hand: ['EA', 'E9', 'GK', 'S8'], choose: 'hand', ok: ['E9', 'S8'],
        prompt: 'Gleicher Stich, aber jetzt ist <b>Sepp dein Gegner</b>. Was spielst du?', wrong: c => `Damit schenkst du den Gegnern ${augen(C.points(c))}.`, success: 'Richtig – von dir gibt es hier keine Augen.', hint: 'Gewinnen kannst du nicht. Welche Karte zählt nichts?' }
    ] },
    { id: 'stichzaehlen', title: 'Gewinner und Augen', desc: 'Beides zusammen üben.', steps: [
      { type: 'winner', n: 3, gen: k => trickGen(['stechen', 'farbe', 'trumpf'][k])(), prompt: 'Wer gewinnt den Stich?', hint: 'Erst Trümpfe suchen, sonst zählt die angespielte Farbe.' },
      { type: 'quiz', n: 4, gen() {
        const t = until(() => trickGen(any(['stechen', 'farbe', 'trumpf']))(), x => C.sum(x.trick.cards) >= 6);
        return { ...t, prompt: 'Wie viele Augen bringt dieser Stich?', explain: `${sumText(t.trick.cards)}. ${whyWins(t.trick.cards)}`, ...numbers(C.sum(t.trick.cards)) };
      } }
    ] }
  ]
},
{
  id: 'ablauf', title: 'Der Spielablauf', desc: 'Vom Geben über die Ansage und die acht Stiche bis zur Abrechnung.',
  lessons: [
    { id: 'geben', title: 'Mischen und Geben', desc: 'Acht Karten für jeden.', steps: [
      { type: 'intro', seats: { 3: 'gibt', 0: 'kommt raus' },
        text: 'Einer ist der <b>Geber</b>, hier Kare. Er mischt und lässt den Spieler rechts von sich <b>abheben</b>. Dann gibt er im Uhrzeigersinn aus: jedem zweimal vier Karten, also <b>acht</b>. Wer links vom Geber sitzt, ist <b>Vorhand</b> – hier du.' },
      { type: 'intro', seats: { 3: 'gibt', 0: 'kommt raus' },
        text: 'Die Vorhand <b>„kommt raus“</b>: Sie sagt als Erste an und spielt die erste Karte aus. Nach jeder Runde gibt der Nächste im Uhrzeigersinn, so kommt jeder einmal dran.' },
      { type: 'quiz', n: 3, gen(k) {
        const d = [1, 0, 2][k];
        return { seats: { [d]: 'gibt' }, prompt: `${SEAT[d]} ${d ? 'gibt' : 'gibst'}. Wer spielt zum ersten Stich aus?`, options: SEAT, answer: C.next(d), explain: 'Es beginnt, wer links vom Geber sitzt – im Uhrzeigersinn also der Nächste.' };
      } },
      { type: 'quiz', prompt: 'Wie viele Stiche gibt es in einer Runde?', options: ['4', '8', '14', '32'], answer: 1, explain: 'Jeder hat acht Karten und legt in jeden Stich eine – macht acht Stiche.' }
    ] },
    { id: 'ansagen', title: 'Ansagen', desc: '„Weiter“ oder „Ich spiele“.', steps: [
      { type: 'intro', seats: { 3: '„Ich spiele!“', 0: '„Weiter.“', 1: '„Weiter.“', 2: '„Weiter.“' },
        text: 'Jetzt schaut jeder seine Karten an. Reihum, beginnend mit der Vorhand, sagt jeder <b>„Weiter“</b> (kein Spiel) oder <b>„Ich spiele“</b>. Wer spielt, will mit seiner Partei 61 Augen schaffen.' },
      { type: 'intro', text: `Wollen mehrere spielen, gewinnt das <b>höhere Spiel</b>:${table([['Solo', 'am höchsten'], ['Wenz', 'dazwischen'], ['Sauspiel', 'am niedrigsten']])}Bei gleich hohen Spielen hat Vorrang, wer <b>früher</b> an der Reihe war.` },
      { type: 'quiz', prompt: 'Du kommst raus und sagst ein Sauspiel an. Sepp meldet danach einen Wenz. Was wird gespielt?', options: ['Dein Sauspiel', 'Sepps Wenz'], answer: 1, explain: 'Der Wenz ist das höhere Spiel. Du könntest nur noch mit einem Solo darüber gehen.' },
      { type: 'quiz', prompt: 'Du und Sepp wollt beide ein Sauspiel. Du bist vor ihm an der Reihe. Wer spielt?', options: ['Du', 'Sepp', 'Es wird neu gegeben'], answer: 0, explain: 'Bei gleich hohen Spielen gilt: Wer zuerst dran war, darf spielen.' },
      { type: 'quiz', prompt: 'Alle vier sagen „Weiter“. Was passiert?', options: ['Der Geber muss spielen', 'Das kommt auf die Hausregel an'], answer: 1, explain: 'Meist wirft man zusammen und gibt neu. Manche Runden spielen dann einen Ramsch oder lassen den Besitzer des Eichel-Obers spielen. Am besten vorher ausmachen!' }
    ] },
    { id: 'spielarten', title: 'Die drei Spielarten', desc: 'Sauspiel, Wenz und Solo.', steps: [
      { type: 'intro', groups: [{ label: 'Rufbare Säue', cards: ['EA', 'GA', 'SA'] }],
        text: 'Das <b>Sauspiel</b> ist das normale Spiel, <b>zwei gegen zwei</b>. Der Spieler ruft eine Sau, etwa: „Ich spiele auf die Blaue.“ Wer die Gras-Sau hat, ist sein Mitspieler – verrät es aber nicht! Trumpf sind Ober, Unter und Herz.' },
      { type: 'intro', groups: [{ label: 'Nur vier Trümpfe', cards: C.allTrumps(WENZ) }, { label: 'So sieht jetzt jede Farbe aus', cards: ['A', 'Z', 'K', 'O', '9', '8', '7'].map(r => 'H' + r) }],
        text: 'Beim <b>Wenz</b> spielt einer <b>allein gegen drei</b>. Trumpf sind <b>nur die vier Unter</b>. Die Ober sind einfache Farbkarten zwischen König und 9, und auch Herz ist eine ganz normale Farbe.' },
      { type: 'mark', n: 2, gen() {
        const h = until(() => deal(8), x => { const u = x.filter(c => c[1] === 'U').length; return u >= 1 && u <= 3 && x.some(c => c[1] === 'O'); });
        return { g: WENZ, choose: h, ok: h.filter(c => c[1] === 'U'), prompt: 'Sepp spielt einen <b>Wenz</b>. Markiere alle Trümpfe.', wrong: c => trumpWhy(WENZ)(c) + ' Beim Wenz sind es nur die Unter.', hint: 'Beim Wenz sind nur die Unter Trumpf.' };
      } },
      { type: 'intro', groups: [{ label: 'Trümpfe beim Schellen-Solo', cards: C.allTrumps(SOLO('S')) }],
        text: 'Beim <b>Solo</b> spielt man ebenfalls <b>allein gegen drei</b> und sucht sich die Trumpffarbe aus. Ober und Unter bleiben Trumpf, statt Herz kommt zum Beispiel <b>Schellen</b> dazu.' },
      { type: 'mark', n: 2, gen(k) {
        const g = SOLO(k ? 'E' : 'G'), h = until(() => deal(8), x => { const t = x.filter(c => C.isTrump(c, g)).length; return t >= 3 && t <= 6 && x.some(c => c[0] === 'H' && !C.isTrump(c, g)) && x.some(c => c[0] === g.suit && !'OU'.includes(c[1])); });
        return { g, choose: h, ok: h.filter(c => C.isTrump(c, g)), prompt: `Kare spielt ein <b>${C.SUIT_NAME[g.suit]}-Solo</b>. Markiere alle Trümpfe.`, wrong: trumpWhy(g), hint: `Ober, Unter und ${C.SUIT_NAME[g.suit]} – Herz nicht.` };
      } },
      { type: 'quiz', prompt: 'Wer spielt beim Sauspiel zusammen?', options: ['Immer die, die sich gegenübersitzen', 'Der Spieler und wer die gerufene Sau hat', 'Der Spieler allein gegen drei'], answer: 1, explain: 'Die Partner stehen also in jeder Runde neu fest – und der Spieler weiß zunächst nicht, wer ihm hilft.' }
    ] },
    { id: 'runde', title: 'Acht Stiche', desc: 'Schau einer Runde zu.', steps: [
      { type: 'intro', trick: { lead: 0, cards: ['H8', 'HK', 'EU', 'H9'] },
        text: 'Die Vorhand spielt den ersten Stich an. Danach gilt: <b>Wer den Stich gewinnt, spielt den nächsten aus.</b> Hier gewinnt Sepp mit dem Eichel-Unter – er nimmt die Karten verdeckt zu sich und spielt als Nächster aus.' },
      { type: 'quiz', n: 3, gen: k => {
        const t = trickGen(['farbe', 'stechen', 'trumpf'][k])(), w = (t.trick.lead + C.winnerIdx(t.trick.cards)) % 4;
        return { ...t, prompt: 'Wer spielt den nächsten Stich aus?', options: SEAT, answer: w, explain: whyWins(t.trick.cards) };
      } },
      { type: 'play', role: 'watch', prompt: 'Hier spielen alle vier Plätze von selbst. Schau dir an, <b>warum</b> welche Karte fällt.' }
    ] },
    { id: 'abrechnen', title: 'Abrechnen', desc: '61, Schneider, Schwarz und Laufende.', steps: [
      { type: 'intro', text: `Nach acht Stichen zählen beide Parteien ihre Augen:${table([['61 und mehr', 'Spielerpartei gewinnt'], ['60 und weniger', 'Gegenpartei gewinnt'], ['30 und weniger', 'Spielerpartei ist Schneider'], ['91 und mehr', 'Gegenpartei ist Schneider'], ['kein Stich', 'Schwarz']])}<b>Schneider</b> und <b>Schwarz</b> machen das Spiel teurer.` },
      { type: 'quiz', n: 6, gen: settleGen([[65, 72, 88], [40, 52, 58], [60], [91, 97, 104], [30, 22, 14], [90, 31, 61]]) },
      { type: 'intro', groups: [{ label: 'Drei Laufende in einer Partei', cards: ['EO', 'GO', 'HO'] }],
        text: `<b>Laufende</b> sind die höchsten Trümpfe ohne Lücke in einer Partei. Ab drei (beim Wenz ab zwei) zählt jeder extra. Wie teuer es wird, macht ihr vorher aus. Ein verbreiteter Tarif:${table([['Sauspiel', '20 Cent'], ['Solo, Wenz', '50 Cent'], ['Schneider', '+ 10'], ['Schwarz', 'noch einmal + 10'], ['je Laufender', '+ 10']])}` },
      { type: 'quiz', prompt: 'Ihr gewinnt ein <b>Sauspiel</b> mit <b>95 Augen</b> und hattet <b>drei Laufende</b>. Was zahlt jeder Gegner nach diesem Tarif?', options: ['30 Cent', '50 Cent', '60 Cent', '80 Cent'], answer: 2, explain: '20 (Sauspiel) + 10 (Schneider) + 3 × 10 (Laufende) = 60 Cent.' }
    ] }
  ]
},
{
  id: 'sauspiel', title: 'Das Sauspiel', desc: 'Rufen, die Rufsau – und ganze Runden gegen den Computer.',
  lessons: [
    { id: 'rufen', title: 'Eine Sau rufen', desc: 'Welche Sau darfst du rufen?', steps: [
      { type: 'intro', groups: [{ label: '„die Alte“, „die Blaue“, „die Kugel“', cards: ['EA', 'GA', 'SA'] }],
        text: 'Du rufst eine Sau, die du <b>nicht selbst hast</b>. Bedingung: Du brauchst mindestens <b>eine andere Karte dieser Farbe</b>. Ober und Unter gelten nicht, sie sind Trumpf. Die <b>Herz-Sau</b> ist Trumpf und nie rufbar.' },
      { type: 'intro', hand: ['EO', 'GU', 'HK', 'H9', 'H7', 'EA', 'G8', 'SU'],
        text: 'Mit diesem Blatt geht nur <b>„auf die Blaue“</b>. Die Eichel-Sau hast du selbst. Bei Schellen hast du nur den Unter – und der ist Trumpf.' },
      { type: 'mark', n: 4, gen: callGen, prompt: 'Welche Säue darfst du mit diesem Blatt <b>rufen</b>? Markiere alle.', hint: 'Fehlt dir die Sau, und hast du eine 10, einen König, 9, 8 oder 7 dieser Farbe?' }
    ] },
    { id: 'rufsau', title: 'Regeln für die Rufsau', desc: 'Suchen, zugeben, davonlaufen.', steps: [
      { type: 'intro', trick: { lead: 3, cards: ['G8'] }, hand: ['HU', 'H8', 'GA', 'GK', 'SZ'], ok: ['GA'], showOk: true,
        text: 'Gerufen ist die <b>Blaue</b>, und du hast sie. Spielt jemand Gras an, wird die Sau <b>gesucht</b>: Dann <b>musst</b> du sie zugeben – auch wenn du noch anderes Gras hast. Jetzt wissen alle, wer zusammengehört.' },
      { type: 'pick', g: { t: 'sau', call: 'S' }, trick: { lead: 3, cards: ['S9'] }, hand: ['GO', 'H9', 'SA', 'SK', 'S7', 'E8'], choose: 'hand', ok: ['SA'], prompt: 'Gerufen ist die <b>Kugel</b> (Schellen-Sau). Kare spielt die Schellen-9. Was musst du spielen?',
        wrong: c => C.explainIllegal(['GO', 'H9', 'SA', 'SK', 'S7', 'E8'], c, 'S9', { t: 'sau', call: 'S' }), hint: 'Die Rufsau wird gesucht.' },
      { type: 'mark', g: { t: 'sau', call: 'S' }, trick: { lead: 3, cards: ['EK'] }, hand: ['GO', 'H9', 'SA', 'SK', 'G7'], choose: 'hand', ok: ['GO', 'H9', 'SK', 'G7'], prompt: 'Wieder ist die <b>Kugel</b> gerufen. Kare spielt Eichel, und du hast keine. Markiere alle <b>erlaubten</b> Karten.',
        wrong: c => c === 'SA' ? 'Die Rufsau darfst du nicht abwerfen, solange sie nicht gesucht wurde (nur im letzten Stich).' : 'Diese Karte ist erlaubt – du bist frei.', hint: 'Du bist frei – aber für eine Karte gilt eine Sonderregel.' },
      { type: 'intro', hand: ['EU', 'H8', 'GA', 'GK', 'G9', 'G8', 'E7', 'SK'], ok: ['GK', 'G9', 'G8'], showOk: true,
        text: 'Wer die Rufsau hat, darf aus ihrer Farbe selbst nur <b>die Sau</b> anspielen. Ausnahme: Mit <b>vier oder mehr</b> Karten dieser Farbe (samt Sau) darf man eine kleinere spielen – man <b>läuft davon</b>. Danach ist die Sau eine normale Karte.' },
      { type: 'quiz', prompt: 'Wer möchte die Rufsau möglichst früh suchen?', options: ['Der Spieler', 'Die Gegner des Spielers'], answer: 1, explain: 'Die Gegner wollen wissen, wem sie schmieren dürfen – und die Sau im besten Fall gleich stechen. Die Spielerpartei spielt lieber Trumpf.' }
    ] },
    { id: 'blatt', title: 'Wann soll ich spielen?', desc: 'Ein gutes Blatt erkennen.', steps: [
      { type: 'intro', hand: ['EO', 'HO', 'GU', 'HK', 'H8', 'EA', 'G9', 'G7'],
        text: '<b>Faustregel</b> fürs Sauspiel: mindestens <b>fünf Trümpfe</b>, darunter etwa drei Ober und Unter – oder sechs Trümpfe mit zwei guten. Eine eigene Farb-Sau und wenige verschiedene Farben helfen zusätzlich. Dieses Blatt ist gut: „Auf die Blaue!“' },
      { type: 'quiz', hand: ['GO', 'EU', 'SU', 'HA', 'H9', 'H7', 'EK', 'E8'], prompt: 'Was sagst du mit diesem Blatt?', options: ['Weiter', 'Sauspiel auf die Alte', 'Sauspiel auf die Blaue'], answer: 1, explain: 'Sechs Trümpfe mit einem Ober und zwei Untern – spielen! Rufen geht nur auf Eichel, denn Gras hast du keines.' },
      { type: 'quiz', hand: ['SO', 'H8', 'EA', 'EZ', 'GK', 'G9', 'SZ', 'S7'], prompt: 'Und mit diesem?', options: ['Weiter', 'Sauspiel auf die Blaue', 'Sauspiel auf die Kugel'], answer: 0, explain: 'Nur zwei Trümpfe – damit verlierst du schnell die Kontrolle. Lieber „Weiter“ und die Augen in Sicherheit bringen.' },
      { type: 'quiz', hand: ['EO', 'GO', 'EU', 'HZ', 'H7', 'EA', 'GA', 'S9'], prompt: 'Und hier?', options: ['Weiter', 'Sauspiel auf die Alte', 'Sauspiel auf die Kugel'], answer: 2, explain: 'Ein starkes Blatt. Eichel- und Gras-Sau hast du selbst, also bleibt die Kugel.' }
    ] },
    { id: 'erstes', title: 'Dein erstes Sauspiel', desc: 'Du bist der Spieler.', steps: [
      { type: 'intro', text: 'Drei Tipps für den Spieler:<ul><li><b>Trumpf anspielen!</b> So ziehst du den Gegnern die Trümpfe heraus.</li><li>Achte darauf, <b>wer die Rufsau legt</b> – ihm darfst du schmieren.</li><li>Zähle mit: Bei <b>61 Augen</b> hast du gewonnen.</li></ul>' },
      { type: 'play', role: 'player', prompt: 'Du hast ein gutes Blatt und spielst ein <b>Sauspiel</b>.' }
    ] },
    { id: 'ganze', title: 'Eine ganze Runde', desc: 'Mit Ansagen – mal Spieler, mal Gegner.', steps: [
      { type: 'intro', text: 'Jetzt eine echte Runde: Sag „Weiter“ oder ein Sauspiel an. Spielt ein anderer, schau nach, ob du die <b>Rufsau</b> hast. Dann hilfst du dem Spieler – sonst bist du sein Gegner und suchst die Rufsau. <span class="muted">(Hier gibt es nur Sauspiele. Wenz und Solo spielst du im nächsten Kapitel.)</span>' },
      { type: 'play', role: 'free', prompt: 'Eine Runde Sauspiel.' }
    ] }
  ]
},
{
  id: 'allein', title: 'Wenz und Solo', desc: 'Allein gegen drei: Rangfolge, gutes Blatt, eigenes Spiel und Gegenspiel.',
  lessons: [
    { id: 'wenzregeln', title: 'Der Wenz im Stich', desc: 'Nur die Unter stechen.', steps: [
      { type: 'intro', groups: [{ label: 'Alle vier Trümpfe', cards: C.allTrumps(WENZ) }, { label: 'Eine Farbe beim Wenz', cards: ['A', 'Z', 'K', 'O', '9', '8', '7'].map(r => 'E' + r) }],
        text: 'Beim <b>Wenz</b> gibt es nur <b>vier Trümpfe</b>: die Unter. Jede der vier Farben hat sieben Karten, auch Herz. Der <b>Ober</b> reiht sich zwischen König und 9 ein.' },
      { type: 'sort', gen() {
        const x = any(C.SUITS), o = ['A', 'Z', 'K', 'O', '9', '8', '7'].map(r => x + r);
        return { choose: shuffle(o.slice()), ok: o, prompt: `Es ist <b>Wenz</b>. Sortiere <b>${C.SUIT_NAME[x]}</b> – die stärkste Karte zuerst.`, wrong: () => 'Es gibt noch eine stärkere Karte.', hint: 'Sau, 10, König, Ober, 9, 8, 7.' };
      } },
      { type: 'winner', n: 4, gen: k => trickGen(['farbe', 'stechen', 'farbe', 'trumpf'][k], WENZ)(), prompt: 'Es ist <b>Wenz</b>. Wem gehört der Stich?', hint: 'Liegt ein Unter im Stich? Sonst zählt nur die angespielte Farbe.' },
      { type: 'mark', n: 3, gen: () => legalGen(WENZ), prompt: 'Es ist <b>Wenz</b>. Kare spielt aus. Markiere <b>alle Karten, die du spielen darfst</b>.', hint: 'Ober und Herz sind ganz normale Farbkarten.' }
    ] },
    { id: 'wenzblatt', title: 'Ein Blatt für den Wenz', desc: 'Unter und lange Farben von oben.', steps: [
      { type: 'intro', hand: ['EU', 'HU', 'GA', 'GZ', 'GK', 'SA', 'S8', 'E9'],
        text: '<b>Faustregel:</b> mindestens <b>zwei Unter</b> und Farben, die <b>von oben her lückenlos</b> sind: Sau, 10, König … Höchstens drei Karten sollten schwach sein. Hier gewinnen Gras-Sau, -10 und -König der Reihe nach, sobald die Unter der Gegner weg sind.' },
      { type: 'quiz', hand: ['EU', 'GU', 'EA', 'EZ', 'SA', 'SZ', 'HA', 'H9'], prompt: 'Taugt dieses Blatt für einen Wenz?', options: ['Ja', 'Nein'], answer: 0, explain: 'Ja: die zwei höchsten Unter und fünf Farbkarten, die von oben her lückenlos sind.' },
      { type: 'quiz', hand: ['EO', 'GO', 'SU', 'HA', 'HK', 'H8', 'E9', 'G7'], prompt: 'Und dieses?', options: ['Ja', 'Nein'], answer: 1, explain: 'Nein. Beim Wenz sind die beiden Ober und die Herzkarten kein Trumpf – übrig bleibt ein einziger, der kleinste Unter.' },
      { type: 'quiz', prompt: 'Warum spielt man beim Wenz meist zuerst die Unter an?', options: ['Damit die Gegner ihre Unter verlieren', 'Weil Unter viele Augen zählen'], answer: 0, explain: 'Sind alle Unter gefallen, kann niemand mehr deine Säue und Zehner stechen.' }
    ] },
    { id: 'wenzspielen', title: 'Dein erster Wenz', desc: 'Du spielst allein gegen drei.', steps: [
      { type: 'intro', text: 'So gehst du vor:<ul><li>Zieh mit deinen <b>höchsten Untern</b> die Trümpfe der anderen.</li><li>Zähle mit: Es gibt nur <b>vier</b>.</li><li>Spiel danach deine Farben <b>von oben</b> herunter.</li></ul>Auch allein brauchst du <b>61 Augen</b>.' },
      { type: 'play', role: 'player', game: 'wenz', prompt: 'Du spielst einen <b>Wenz</b>.' }
    ] },
    { id: 'soloblatt', title: 'Ein Blatt für das Solo', desc: 'Welche Farbe wird Trumpf?', steps: [
      { type: 'intro', hand: ['EO', 'GO', 'EU', 'SA', 'SZ', 'S9', 'S7', 'EA'],
        text: '<b>Faustregel:</b> mindestens <b>sechs Trümpfe</b>, darunter zwei Ober, und daneben höchstens eine schwache Farbkarte. Als Trumpf wählst du die Farbe, von der du am meisten hast. Hier wird es ein <b>Schellen-Solo</b> mit sieben Trümpfen. Beim Herz-Solo sind die Trümpfe wie beim Sauspiel.' },
      { type: 'quiz', n: 4, gen: soloSuitGen, prompt: 'Du willst ein Solo spielen. Welche Farbe machst du zum <b>Trumpf</b>?' },
      { type: 'winner', n: 3, gen: k => { const x = ['G', 'S', 'E'][k]; return { ...trickGen(k === 1 ? 'trumpf' : 'stechen', SOLO(x))(), prompt: `Es ist <b>${C.SUIT_NAME[x]}-Solo</b>. Wem gehört der Stich?`, hint: `Trumpf sind Ober, Unter und ${C.SUIT_NAME[x]}.` }; } },
      { type: 'mark', n: 2, gen: k => { const x = ['S', 'G'][k]; return { ...legalGen(SOLO(x)), prompt: `Es ist <b>${C.SUIT_NAME[x]}-Solo</b>. Markiere <b>alle Karten, die du spielen darfst</b>.`, hint: 'Herz ist hier eine normale Farbe.' }; } }
    ] },
    { id: 'solospielen', title: 'Dein erstes Solo', desc: 'Farbe wählen und allein gewinnen.', steps: [
      { type: 'play', role: 'player', game: 'solo', prompt: 'Du hast ein Blatt für ein <b>Solo</b>.' }
    ] },
    { id: 'gegenspiel', title: 'Zu dritt gegen einen', desc: 'Gegen Wenz und Solo verteidigen.', steps: [
      { type: 'intro', text: 'Spielt ein anderer Wenz oder Solo, seid ihr übrigen <b>drei Partner</b>:<ul><li>Gewinnt ein Partner den Stich sicher, <b>schmiere</b> ihm.</li><li>Gewinnt der Alleinspieler, gib ihm <b>möglichst wenig</b>.</li><li>Zusammen reichen euch <b>60 Augen</b>.</li></ul>' },
      { type: 'pick', g: WENZ, trick: { lead: 1, cards: ['HK', 'HA', 'H8'] }, hand: ['GO', 'SA', 'HZ', 'H7', 'E9'], choose: 'hand', ok: ['HZ'],
        prompt: 'Kare spielt einen <b>Wenz</b>. Resi hat den Herz-König angespielt, Sepp die Sau gelegt. Was spielst du als Letzter?',
        wrong: c => C.explainIllegal(['GO', 'SA', 'HZ', 'H7', 'E9'], c, 'HK', WENZ) || 'Die Herz-7 ist erlaubt, bringt aber nichts. Der Stich gehört schon deiner Partei!', success: 'Genau: Sepp ist dein Partner, der Stich ist sicher – 10 Augen extra.', hint: 'Du musst Herz bedienen. Wem gehört der Stich gerade?' },
      { type: 'play', role: 'against', prompt: 'Einer der anderen spielt allein.' }
    ] },
    { id: 'alles', title: 'Alle Spielarten', desc: 'Ansagen, überbieten, spielen.', steps: [
      { type: 'intro', text: 'Jetzt ist alles erlaubt: <b>Sauspiel, Wenz und Solo</b>. Wer später dran ist, muss höher spielen: Wenz schlägt Sauspiel, Solo schlägt Wenz. Wirst du überboten, darfst du einmal nachlegen – ein gleich hohes Spiel genügt dann, weil du früher dran warst. <span class="muted">Ganze Partien mit Kontostand gibt es im Hauptmenü unter „Schafkopf“.</span>' },
      { type: 'play', role: 'free', all: true, prompt: 'Eine Runde Schafkopf.' }
    ] }
  ]
}
];
