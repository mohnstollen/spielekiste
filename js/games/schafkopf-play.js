// Schafkopf: freie Partien über mehrere Runden mit wechselndem Geber, Spielzettel und Kontostand.
// Der Spielstand wird nach jeder Karte gesichert: { total, rules, double, n, dealer, bal, log, round (laufende Runde), last (Ergebnis auf dem Schirm) }
import * as C from '../lib/schafkopf-core.js';
import { SEATS } from '../lib/schafkopf-lessons.js';
import { playRound } from '../lib/schafkopf-table.js';
import * as R from '../lib/schafkopf-rules.js';

const ROUNDS = { r4: 4, r8: 8, r16: 16 };
const money = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
const cls = v => v > 0 ? 'plus' : v < 0 ? 'minus' : '';

// Spielzettel: eine Zeile je Runde, darunter der Kontostand
const sheetHTML = st => `<table class="sk-sheet"><thead><tr><th></th>${SEATS.map(n => `<th>${n}</th>`).join('')}</tr></thead>
  <tbody>${st.log.map((r, i) => `<tr><td>${i + 1}. ${r.game}<small>${r.who} · ${r.pts} Augen${r.mult > 1 ? ` · ×${r.mult}` : ''}</small></td>${r.d.map(v => `<td class="${cls(v)}">${money(v)}</td>`).join('')}</tr>`).join('')}</tbody>
  <tfoot><tr><td>Kontostand</td>${st.bal.map(v => `<td class="${cls(v)}">${money(v)}</td>`).join('')}</tr></tfoot></table>`;

// Nur Partien mit Standardregeln sind vergleichbar und kommen in die Bestenliste
const resultOf = ({ bal, total, rules }) => {
  const v = bal[0], std = R.isStandard(rules), place = `Platz ${1 + bal.filter(b => b > v).length} von 4 nach ${total} Runden`;
  return { won: v > 0, draw: v === 0, value: v > 0 && std ? v : null, detail: place, message: `Kontostand: ${money(v)} Cent. ${place}.${v > 0 && !std ? ' (Mit eigenen Regeln ohne Bestenliste.)' : ''}`,
    title: v > 0 ? '🎉 Im Plus!' : v < 0 ? '😕 Im Minus' : '🤝 Genau null' };
};

const game = {
  id: 'schafkopf-partie', name: 'Schafkopf', icon: '🌰',
  desc: 'Freie Partien gegen drei Computerspieler – mit Sauspiel, Wenz, Solo, Spielzettel und Kontostand.',
  help: `<ul><li>Du sitzt mit Resi, Sepp und Kare am Tisch. Alle fangen bei 0 Cent an, der Geber wechselt nach jeder Runde.</li>
    <li>Reihum wird angesagt: „Weiter“, Sauspiel, Wenz oder Solo. Das höhere Spiel gilt. Sagen alle „Weiter“, wird normalerweise neu gegeben; das zählt nicht als Runde.</li>
    <li><b>Standardtarif:</b> Sauspiel 20, Wenz und Solo 50 Cent. Schneider, Schwarz und jeder Laufende (ab drei, beim Wenz ab zwei) kosten je 10 mehr.</li>
    <li><b>Tarif und Hausregeln</b> legst du vor der ersten Runde fest: eigene Beträge, Kontra und Re, mit oder ohne Wenz und was passiert, wenn alle „Weiter“ sagen (neu geben, Doppelrunde, Ramsch oder der Eichel-Ober muss spielen). Deine Einstellung bleibt für die nächste Partie gespeichert.</li>
    <li>Beim Sauspiel bekommt jeder Gewinner diesen Betrag von einem Verlierer. Wer allein spielt, rechnet mit allen drei Gegnern ab.</li>
    <li><b>💡 Tipp</b> hilft beim Ansagen und Ausspielen und kostet nichts. <b>📋 Zettel</b> zeigt alle Runden.</li>
    <li>Gewonnen hast du, wenn du am Ende im Plus bist. Die Bestenliste wertet den Kontostand – aber nur bei Standardtarif und Standardregeln, sonst wären die Beträge nicht vergleichbar.</li>
    <li>Die Regeln erklärt der <b>Schafkopf-Tutor</b>.</li></ul>`,
  variants: Object.entries(ROUNDS).map(([id, n]) => ({ id, label: `${n} Runden` })),
  metric: { type: 'points', unit: 'Cent', better: 'high', label: 'Kontostand am Ende' },
  abandon: s => !s || !s.n ? null : s.n >= s.total ? resultOf(s) : { won: false },

  start(el, ctx) {
    const total = ROUNDS[ctx.variant];
    const st = ctx.saved || { total, rules: null, double: false, n: 0, dealer: Math.floor(Math.random() * 4), bal: [0, 0, 0, 0], log: [], round: null, last: null };
    if (ctx.saved && !st.rules) st.rules = R.clean();         // Partien aus der Zeit vor den Hausregeln
    const save = () => ctx.save(st);
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
    let cur = null;

    el.innerHTML = `<div class="cs sk">
      <div class="cs-prompt"></div>
      <div class="sk-bd"></div>
      <div class="cs-opts"></div>
      <div class="cs-fb" aria-live="polite"></div>
      <div class="sk-sheetbox" hidden></div>
      <div class="cs-btns"><button class="btn" data-a="tip">💡 Tipp</button><button class="btn" data-a="x"></button></div>
      <div class="tools"><button class="btn small" data-a="sheet">📋 Zettel</button><button class="btn small" data-a="rules">⚖️ Regeln</button><button class="btn small" data-a="new">↺ Neue Partie</button></div>
    </div>`;
    const $ = s => el.querySelector(s);
    const bd = $('.sk-bd'), promptEl = $('.cs-prompt'), fbEl = $('.cs-fb'), optsEl = $('.cs-opts'), sheet = $('.sk-sheetbox');
    const tipBtn = $('[data-a=tip]'), xBtn = $('[data-a=x]');
    const fb = (html, c = '') => { fbEl.className = 'cs-fb ' + c; fbEl.innerHTML = html || ''; };
    const setX = (label, primary) => { xBtn.hidden = !label; xBtn.textContent = label || ''; xBtn.className = primary ? 'btn primary' : 'btn'; };
    const ui = { bd, promptEl, fbEl, optsEl, tipBtn, nextBtn: { hidden: true }, setX, fb, later, clearTimers,
      ready: fb, miss: html => fb(html, 'bad'), spendTip() {},
      flash(b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); },
      cardEl: c => bd.querySelector(`button[data-c="${c}"]`) };
    const info = () => ctx.setInfo(`Runde ${Math.min(st.last ? st.n : st.n + 1, total)}/${total}`);

    // Startbildschirm: Tarif und Hausregeln wählen
    function setup() {
      const box = document.createElement('div');
      el.firstElementChild.hidden = true;
      el.appendChild(box);
      R.editor(box, ctx.profile.id, rules => {
        box.remove();
        el.firstElementChild.hidden = false;
        st.rules = rules;
        round();
      });
      ctx.setInfo(`${total} Runden`);
    }
    function round() {
      st.last = null; cur = null;
      sheet.hidden = true;
      $('[data-a=sheet]').hidden = !st.log.length;
      info();
      cur = playRound(ui, { role: 'free', all: true, prompt: `Runde ${st.n + 1} von ${total}`, party: {
        dealer: st.dealer, saved: st.round, rules: st.rules,
        double: () => st.double,
        onPass() { if (st.rules.pass === 'doppelt') { st.double = true; save(); } },
        note: p => ` <span class="sk-bal ${cls(st.bal[p])}">${money(st.bal[p])}</span>`,
        onChange(r) { st.round = r; save(); },
        onSettled(r, res, text, won) {
          const d = C.payout(r, res);
          d.forEach((v, p) => { st.bal[p] += v; });
          st.log.push({ game: r.g.t === 'sau' ? 'Sauspiel' : C.gameName(r.g), pts: res.pts, d, mult: res.mult,
            who: (!res.ramsch ? C.team(r) : res.march >= 0 ? [res.march] : res.losers).map(p => SEATS[p]).join(' + ') });
          st.double = false;
          st.n++; st.dealer = C.next(st.dealer);
          st.round = null; st.last = { text, won };
          save();
          settled();
        } } });
    }
    // Ergebnis der Runde mit Spielzettel
    function settled() {
      cur = null;
      const d = st.log[st.log.length - 1].d[0], end = st.n >= total;
      promptEl.innerHTML = end ? 'Die Partie ist zu Ende.' : `Runde ${st.n} von ${total} ist vorbei.`;
      bd.innerHTML = ''; optsEl.innerHTML = ''; tipBtn.hidden = true;
      fb(`${st.last.text}<br>${d ? `Du ${d > 0 ? 'bekommst' : 'zahlst'} <b>${Math.abs(d)} Cent</b>.` : ''}`, st.last.won ? 'ok' : 'tip');
      sheet.hidden = false; sheet.innerHTML = sheetHTML(st);
      $('[data-a=sheet]').hidden = true;
      setX(end ? 'Zum Endergebnis ›' : 'Nächste Runde ›', true);
      info();
      window.scrollTo(0, 0);
    }
    const finish = () => ctx.finish({ ...resultOf(st), delay: 0 });

    bd.onclick = e => { const b = e.target.closest('button[data-c]'); if (b && cur) cur.tap(b.dataset.c, b); };
    tipBtn.onclick = () => cur && cur.tip();
    xBtn.onclick = () => { if (!st.last) return cur && cur.x(); if (st.n >= total) finish(); else round(); };
    $('[data-a=sheet]').onclick = () => ctx.modal({ title: 'Spielzettel', html: sheetHTML(st) });
    $('[data-a=rules]').onclick = () => ctx.modal({ title: 'Tarif und Regeln', html: R.summary(st.rules) });
    $('[data-a=new]').onclick = () => ctx.restart(game.abandon(st));

    if (!st.rules) setup(); else if (st.last) settled(); else round();
    return { destroy() { clearTimers(); } };
  }
};
export default game;
