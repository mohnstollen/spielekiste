// Spieltisch für Schafkopf: Kartenreihen, Tisch mit vier Plätzen und der Ablauf einer ganzen Runde.
// Genutzt vom Schafkopf-Tutor (einzelne Übungsrunden) und von den freien Partien (schafkopf-play.js).
import * as C from './schafkopf-core.js';
import { cardHTML } from './schafkopf-cards.js';
import { SEATS } from './schafkopf-lessons.js';
import { shuffle } from './util.js';

/* ---------------- Darstellung ---------------- */
export const row = (cards, { label = '', tag = 'span', cls = () => '', values = false, kind = '' } = {}) => `<div class="sk-group ${kind}">${label ? `<div class="sk-label">${label}</div>` : ''}
  <div class="sk-row ${cards.length > 8 ? 'many' : ''}">${cards.map(c => `<div class="sk-slot">${cardHTML(c, cls(c), tag)}${values ? `<small>${C.points(c)}</small>` : ''}</div>`).join('')}</div></div>`;
// Tisch mit vier Plätzen: Du unten, dann im Uhrzeigersinn links, oben, rechts
export const tableHTML = (slot, note = () => '') => `<div class="sk-table">${SEATS.map((n, p) => `<div class="sk-seat p${p}"><div class="sk-name">${n}${note(p)}</div>${slot(p)}</div>`).join('')}</div>`;
const EMPTY = '<span class="sk-card empty"></span>';
export const trickHTML = (t, tag = 'span') => tableHTML(p => {
  const i = (p - t.lead + 4) % 4;
  return i < t.cards.length ? cardHTML(t.cards[i], '', tag) : EMPTY;
}, p => p === t.lead && t.cards.length ? ' <i>1.</i>' : '');

/* ---------------- Ganze Runde ---------------- */
// ui: Bedienelemente der Seite (bd, promptEl, fbEl, optsEl, tipBtn, nextBtn und Hilfsfunktionen wie fb, setX, later)
// s.role: 'watch' zuschauen, 'player' eigenes Spiel, 'against' gegen einen Alleinspieler, 'free' mit Ansagen
// s.game: eigene Spielart bei 'player' (Vorgabe 'sau'); s.all: Bei den Ansagen sind auch Wenz und Solo erlaubt
// s.party: Runde einer freien Partie { dealer, saved, onChange(stand), onSettled(st, ergebnis, text, gewonnen), note(platz),
//   rules (Hausregeln, siehe schafkopf-rules.js), double (Doppelrunde?), onPass() } –
//   ohne Vorauswahl der Blätter, mit festem Geber und speicherbarem Stand
export function playRound(ui, s) {
  const { bd, promptEl, fbEl, optsEl, tipBtn, nextBtn, setX, fb, ready, miss, spendTip, flash, cardEl, later, clearTimers } = ui;
  const party = s.party, rules = party ? party.rules : { wenz: true, pass: 'neu' };
  const watch = s.role === 'watch', mode = s.game || 'sau';
  const plan = h => s.all || s.role === 'against' ? C.bestGame(h, rules.wenz) : C.goodSauspiel(h) ? { t: 'sau', call: C.bestCall(h) } : null;
  const OWN = { sau: C.goodSauspiel, wenz: C.goodWenz, solo: C.goodSolo };
  let view = null;                                      // Spielart, nach der die Hand vor der Ansage sortiert ist
  let st, log = [], shown = null, picked = false, settled = false, bidTip = null, high = null, bidAt = null, onX = null;       // shown = fertiger Stich, der noch auf dem Tisch liegt
  const who = p => watch && !p ? 'Platz „Du“' : SEATS[p];
  const role = p => (party ? party.note(p) : '') + status(p);
  const status = p => {
    if (!st.g) return st.bids[p] ? `<small>${st.bids[p]}</small>` : p === st.dealer ? '<small>gibt</small>' : '';
    const tag = p === st.player ? 'Spieler' : p === st.partner && (st.known || watch || p === 0) ? 'Rufsau' : '';
    return `<small>${[tag, `${st.tricks[p]} St.`].filter(Boolean).join(' · ')}</small>`;
  };
  function draw() {
    const t = shown ? shown.trick : st.trick, mine = !watch && st.g && !shown && st.turn === 0 && !C.over(st);
    let h = tableHTML(p => {
      const x = t.find(y => y.p === p);
      return x ? cardHTML(x.c, shown && shown.winner === p ? 'good' : '', 'span') : `<span class="sk-card empty ${st.g && !shown && st.turn === p ? 'turn' : ''}"></span>`;
    }, role);
    if (st.hands[0].length) h += row(C.sortHand(st.hands[0], st.g || view || C.SAU), { label: watch ? 'Karten von Platz „Du“' : 'Deine Karten', tag: mine ? 'button' : 'span', kind: 'hand' });
    bd.hidden = false; bd.innerHTML = h;
  }
  const title = () => {
    const { player: p, g } = st, mult = C.multOf(st);
    const times = mult > 1 ? ` <span class="sk-mult">${[st.double > 1 && 'Doppelrunde', st.kontra && 'Kontra', st.re && 'Re'].filter(Boolean).join(' · ')} ×${mult}</span>` : '';
    if (g.t === 'ramsch') { promptEl.innerHTML = `<b>Ramsch</b> – jeder für sich. Wer die meisten Augen bekommt, verliert.${times} <small class="muted">Trumpf: Ober, Unter und Herz.</small>`; return; }
    let t = (p || watch ? `${who(p)} spielt` : 'Du spielst') +
      (g.call ? ` auf <b>${C.CALL_NAME[g.call]}</b> (${C.SUIT_NAME[g.call]}-Sau).` : ` ${g.t === 'wenz' ? 'einen' : 'ein'} <b>${C.gameName(g)}</b>.`);
    if (!g.call) t += ` <small class="muted">Trumpf: ${g.t === 'wenz' ? 'nur die vier Unter' : `Ober, Unter und ${C.SUIT_NAME[g.suit]}`}.</small>`;
    if (!watch && p) t += !g.call ? ' Ihr anderen drei spielt zusammen.' : st.partner === 0 ? ' Du hast die Rufsau – hilf dem Spieler!' : ' Du bist Gegner des Spielers.';
    promptEl.innerHTML = t + times;
  };
  const begin = () => { title(); tipBtn.hidden = watch; optsEl.innerHTML = ''; log = []; if (rules.kontra && st.player >= 0 && !st.kdone) kontra(); else step(); };
  // Vor dem ersten Stich dürfen die Gegner Kontra sagen und der Spieler darauf Re. Beides verdoppelt.
  function kontra() {
    changed(); draw(); title(); tipBtn.hidden = true; optsEl.innerHTML = '';
    const go = () => { st.kdone = true; begin(); };
    const ask = (html, yes, no) => {
      fb(html);
      optsEl.innerHTML = `<button class="btn" data-k="0">Weiter</button><button class="btn" data-k="1">${yes[0]}</button>`;
      optsEl.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; optsEl.innerHTML = ''; if (b.dataset.k === '1') yes[1](); else no(); };
    };
    const say = html => { changed(); draw(); title(); fb(html); setX('Los geht’s ›', true); onX = go; };
    const name = `<b>${st.kontra ? SEATS[st.kontraBy] : ''}</b>`;
    if (!st.kontra) {
      const opps = [0, 1, 2, 3].map(i => (st.vorhand + i) % 4).filter(p => !C.team(st).includes(p));
      for (const p of opps) {
        if (p === 0) {
          if (st.kno) continue;
          return ask('Willst du <b>Kontra</b> geben? Dann verdoppelt sich der Betrag.', ['Kontra!', () => { st.kontra = true; st.kontraBy = 0; kontra(); }], () => { st.kno = true; kontra(); });
        }
        if (C.wantsKontra(st, p)) { st.kontra = true; st.kontraBy = p; return kontra(); }
      }
      return go();
    }
    const head = st.kontraBy ? `${name} sagt <b>Kontra</b>!` : 'Du sagst <b>Kontra</b>!';
    if (st.player === 0) return ask(`${head} Hältst du mit <b>Re</b> dagegen? Dann verdoppelt sich der Betrag noch einmal.`, ['Re!', () => { st.re = true; go(); }], go);
    st.re = C.wantsRe(st);
    say(`${head} ${st.re ? `<b>${SEATS[st.player]}</b> antwortet mit <b>Re</b> – der Betrag vervierfacht sich.` : 'Der Betrag verdoppelt sich.'}`);
  }

  const changed = () => { if (party) party.onChange({ st, shown, high, bidAt }); };
  function resume({ st: old, shown: trick, high: top, bidAt: at }) {
    st = old; shown = trick; high = top; view = st.mine || null;
    promptEl.innerHTML = s.prompt; setX(null);
    if (st.g) begin(); else bidding(at.p, at.n);
  }
  function newDeal() {
    clearTimers();
    for (;;) {
      const d = shuffle(C.DECK.slice()), hands = [0, 1, 2, 3].map(p => d.slice(p * 8, p * 8 + 8)), dealer = party ? party.dealer : Math.floor(Math.random() * 4);
      const plans = hands.map(plan), solo = plans.findIndex((g, p) => p && g && g.t !== 'sau');
      if (s.role === 'player') { if (!OWN[mode](hands[0])) continue; }
      else if (s.role === 'against') { if (solo < 0) continue; }
      else if (!party && !plans.some(Boolean)) continue;       // Runden, in denen alle passen, sind zum Lernen langweilig
      st = Object.assign(C.newRound(hands, C.next(dealer)), { dealer, bids: {}, solo, double: party && party.double() ? 2 : 1 });
      break;
    }
    shown = null; picked = false; settled = false; onX = null; high = null; view = null; bidTip = null; log = []; fb(''); optsEl.innerHTML = ''; nextBtn.hidden = true; setX(null);
    promptEl.innerHTML = s.prompt;
    tipBtn.hidden = watch;
    if (s.role === 'against') { C.announce(st, st.solo, plan(st.hands[st.solo])); return begin(); }
    if (s.role !== 'player') return bidding(st.vorhand, 0);
    draw();
    if (mode === 'wenz') { C.announce(st, 0, { t: 'wenz' }); return begin(); }
    if (mode === 'solo') promptEl.innerHTML += ' Welche Farbe machst du zum Trumpf?';
    else promptEl.innerHTML += ' Welche Sau rufst du?';
    bidTip = () => adviseHand(mode);
    chooseSuit(mode);
  }
  const start = g => { picked = true; bidTip = null; fb(''); C.announce(st, 0, g); begin(); };
  // Ansagen reihum ab der Vorhand; high = bisher höchstes Spiel { p, g }
  function bidding(p, n) {
    bidAt = { p, n };
    changed();
    draw();
    if (n === 4) {
      // Wurdest du überboten, darfst du einmal nachlegen. Du warst früher dran, darum reicht ein gleich hohes Spiel.
      if (high && high.p && st.mine) {
        promptEl.innerHTML = `${SEATS[high.p]} überbietet dich mit <b>${C.gameName(high.g)}</b>. Willst du noch höher gehen?`;
        const min = C.RANG[high.g.t];
        st.mine = null;
        return askCall(min, () => { optsEl.innerHTML = ''; fb(''); bidding(p, 4); });
      }
      if (high) { C.announce(st, high.p, high.g); return begin(); }
      tipBtn.hidden = true;
      if (rules.pass === 'ramsch') {
        fb('Alle sagen „Weiter“ – dann wird <b>Ramsch</b> gespielt.');
        onX = () => { C.announce(st, -1, { t: 'ramsch' }); begin(); };
        return setX('Ramsch spielen ›', true);
      }
      const old = st.hands.findIndex(h => h.includes('EO')), calls = C.callable(st.hands[old]);
      if (rules.pass === 'muss' && calls.length) {
        if (old) {
          fb(`Alle sagen „Weiter“. <b>${SEATS[old]}</b> hat den Eichel-Ober und <b>muss</b> ein Sauspiel spielen.`);
          onX = () => { C.announce(st, old, { t: 'sau', call: C.bestCall(st.hands[old]) }); begin(); };
          return setX('Los geht’s ›', true);
        }
        promptEl.innerHTML = 'Alle sagen „Weiter“. Du hast den Eichel-Ober und <b>musst</b> spielen. Welche Sau rufst du?';
        tipBtn.hidden = false;
        bidTip = () => adviseHand('sau');
        return chooseSuit('sau');
      }
      if (party) party.onPass();
      fb(rules.pass === 'muss' ? `Alle sagen „Weiter“. ${old ? `${SEATS[old]} hat den Eichel-Ober, kann` : 'Du hast den Eichel-Ober, kannst'} aber keine Sau rufen – es wird neu gegeben.`
        : `Alle sagen „Weiter“ – es wird zusammengeworfen und neu gegeben.${rules.pass === 'doppelt' ? ' Die nächste Runde zählt <b>doppelt</b>.' : ''}`);
      return setX('🂠 Neu geben', true);
    }
    const min = high ? C.RANG[high.g.t] + 1 : 1;       // wer später dran ist, muss höher spielen
    if (p === 0 && !watch) {
      if (min > (s.all ? 3 : 1)) { st.bids[0] = '„Weiter“'; return bidding(1, n + 1); }
      promptEl.innerHTML = `${high ? `${SEATS[high.p]} sagt <b>${C.gameName(high.g)}</b> an.` : n ? 'Bis jetzt haben alle „Weiter“ gesagt.' : 'Du kommst raus.'} Was sagst du an?`;
      tipBtn.hidden = false;
      return askCall(min, () => { st.bids[0] = '„Weiter“'; optsEl.innerHTML = ''; fb(''); bidding(1, n + 1); }, n);
    }
    tipBtn.hidden = true;
    later(() => {
      const g = plan(st.hands[p]);
      if (g && C.RANG[g.t] >= min) { high = { p, g }; st.bids[p] = `„${g.t === 'sau' ? 'Sauspiel' : C.gameName(g)}“`; }
      else st.bids[p] = '„Weiter“';
      bidding(C.next(p), n + 1);
    }, 650);
  }
  // Tipp zur Ansage; only = nur für diese Spielart, min = kleinster erlaubter Rang
  function adviseHand(only, min = 1) {
    spendTip();
    const h = st.hands[0], count = g => h.filter(c => C.isTrump(c, g)).length;
    const tr = n => `${n} ${n === 1 ? 'Trumpf' : 'Trümpfe'}`;
    if (only === 'solo') { const x = C.bestSoloSuit(h); return fb(`💡 Mit <b>${C.SUIT_NAME[x]}</b> hast du ${tr(count({ t: 'solo', suit: x }))} – das ist deine beste Farbe.`, 'tip'); }
    if (only === 'sau') return fb(`💡 Am besten rufst du <b>${C.CALL_NAME[C.bestCall(h)]}</b>.`, 'tip');
    const g = plan(h);
    if (g && C.RANG[g.t] >= min) return fb(`💡 Ein gutes Blatt mit ${tr(count(g))}: <b>${C.gameName(g)}</b>.`, 'tip');
    fb(`💡 Im normalen Spiel hättest du ${tr(count(C.SAU))}. ` + (min > 1 ? 'Für ein höheres Spiel reicht dein Blatt nicht: „Weiter“.' : 'Für ein eigenes Spiel ist das Blatt eher zu schwach: „Weiter“.'), 'tip');
  }
  function askCall(min, pass, n = 0) {
    const h = st.hands[0], max = s.all ? 3 : 1, kinds = ['sau', 'wenz', 'solo'].filter(t => C.RANG[t] >= min && C.RANG[t] <= max && (t !== 'wenz' || rules.wenz) && (t !== 'sau' || C.callable(h).length));
    const label = { sau: 'Sauspiel', wenz: 'Wenz', solo: 'Solo' };
    const commit = g => {
      optsEl.innerHTML = ''; fb(''); view = g;
      high = { p: 0, g }; st.mine = g; st.bids[0] = `„${g.t === 'sau' ? 'Sauspiel' : C.gameName(g)}“`;
      if (again) return start(g);
      bidding(1, n + 1);
    };
    const again = Object.keys(st.bids).length === 4;       // zweite Chance nach dem Überbieten: danach geht es los
    const menu = () => {
      view = null; draw();
      optsEl.innerHTML = '<button class="btn" data-kind="-">Weiter</button>' + kinds.map(t => `<button class="btn" data-kind="${t}">${label[t]}</button>`).join('');
      optsEl.onclick = e => {
        const b = e.target.closest('[data-kind]');
        if (!b) return;
        const t = b.dataset.kind;
        fb('');
        if (t === '-') return pass();
        if (t === 'wenz') return commit({ t });
        chooseSuit(t, commit, menu);
      };
    };
    tipBtn.hidden = false;
    bidTip = () => adviseHand(null, min);
    menu();
  }
  // Sau rufen bzw. Trumpffarbe wählen; ohne `back` ist es eine Übung, in der falsche Wahlen begründet werden
  function chooseSuit(t, done = start, back = null) {
    const h = st.hands[0], list = t === 'solo' ? C.SUITS : ['E', 'G', 'S'].filter(x => !back || C.callable(h).includes(x));
    optsEl.innerHTML = (back ? '<button class="btn" data-suit="-">‹ Zurück</button>' : '') +
      list.map(x => `<button class="btn" data-suit="${x}">${t === 'solo' ? C.SUIT_NAME[x] : `${C.CALL_NAME[x]} <small>(${C.SUIT_NAME[x]})</small>`}</button>`).join('');
    optsEl.onclick = e => {
      const b = e.target.closest('[data-suit]');
      if (!b || picked) return;
      const x = b.dataset.suit;
      if (x === '-') return back();
      const g = t === 'solo' ? { t, suit: x } : { t, call: x };
      if (t === 'sau') {
        const why = C.callProblem(h, x);
        if (why) { b.classList.add('bad'); return miss(why); }
      } else if (!back) {
        const n = y => h.filter(c => C.isTrump(c, { t, suit: y })).length, best = C.bestSoloSuit(h);
        if (n(x) < n(best)) { b.classList.add('bad'); return miss(`Mit ${C.SUIT_NAME[x]} hättest du nur ${n(x)} Trümpfe. Es gibt eine Farbe, mit der es mehr sind.`); }
      }
      done(g);
    };
  }
  const line = (p, c, why) => `<div><b>${who(p)}</b>: ${C.name(c)}${why ? ` – <span class="muted">${why}</span>` : ''}</div>`;
  function put(c, why) {
    const p = st.turn, before = [...st.trick, { p, c }];
    const done = C.play(st, c);
    log.push(line(p, c, watch ? why : ''));
    if (done) shown = { trick: before, winner: done.winner, points: done.points };
    step();
  }
  function step() {
    changed();
    draw();
    const text = watch ? log.join('') : '';
    if (shown) {
      const w = shown.winner, end = C.over(st);
      const ace = shown.trick.find(x => st.g.call && x.c === st.g.call + 'A');
      fb(`${text}<div><b>${w || watch ? who(w) : 'Du'}</b> ${w || watch ? 'bekommt' : 'bekommst'} den Stich: ${shown.points} Augen.${ace && !watch ? ` Die Rufsau lag bei <b>${ace.p ? SEATS[ace.p] : 'dir'}</b>.` : ''}</div>`, w === 0 && !watch ? 'ok' : '');
      tipBtn.hidden = true;
      return setX(end ? 'Abrechnen ›' : 'Nächster Stich ›', true);
    }
    if (st.turn === 0 && !watch) {
      tipBtn.hidden = false;
      return fb(st.trick.length ? 'Du bist dran.' : 'Du spielst aus.');
    }
    if (watch) fb(text);
    else fb(`${SEATS[st.turn]} überlegt …`);
    later(() => { const r = C.choose(st); put(r.card, r.why); }, watch ? 900 : 600);
  }
  function settle() {
    settled = true;
    const r = C.result(st, party ? rules.tarif : C.TARIF), plus = r.items.map(x => x.join(' ')).join(' + ') || '0', n = r.items.length;
    const price = (r.mult > 1 ? `${n > 1 ? `(${plus})` : plus} × ${r.mult}` : plus) + (n > 1 || r.mult > 1 ? ` = ${r.value}` : '') + ' Cent';
    const names = ps => ps.map(p => p || watch ? who(p) : 'Du').join(' und ');
    let text, won;
    if (r.ramsch) {
      const me = r.losers.includes(0), many = r.losers.length > 1;
      won = !me;
      text = r.march >= 0 ? `<b>Durchmarsch!</b><br>${r.march ? `${SEATS[r.march]} hat alle acht Stiche gemacht und gewinnt` : 'Du hast alle acht Stiche gemacht und gewinnst'} gegen alle.`
        : `<b>${me ? 'Diesmal hat es dich erwischt.' : '🎉 Davongekommen!'}</b><br>${names(r.losers)} ${many ? 'haben je' : me ? 'hast' : 'hat'} mit <b>${r.pts}</b> die meisten Augen und ${many ? 'verlieren' : me ? 'verlierst' : 'verliert'} den Ramsch.`;
      text += `<br><span class="small">Tarif: ${price} an jeden Gewinner</span>`;
    } else {
      const team = C.team(st), mine = team.includes(0), alone = team.length === 1;
      won = r.won === mine;
      const head = watch ? `${alone ? 'Der Alleinspieler' : 'Die Spielerpartei'} ${r.won ? 'gewinnt' : 'verliert'}.` : won ? '🎉 Gewonnen!' : 'Diesmal hat es nicht gereicht.';
      text = `<b>${head}</b><br>${names(team)} ${!alone ? 'haben zusammen' : st.player || watch ? 'hat' : 'hast'} <b>${r.pts}</b> von 120 Augen, die Gegner ${120 - r.pts}.<br><span class="small">Tarif: ${price} ${alone ? 'je Gegner' : 'je Verlierer'}</span>`;
    }
    bd.innerHTML = tableHTML(p => `<b class="sk-pts">${st.pts[p]}</b>`, role).replace('sk-table', 'sk-table seats');
    if (party) return party.onSettled(st, r, text, won);
    setX('↺ Neue Runde');
    ready(text);
    if (!watch && !won) fbEl.className = 'cs-fb tip';
  }
  function x() {
    if (onX) { const f = onX; onX = null; setX(null); return f(); }
    if (!st.g || settled) return newDeal();
    if (!shown) return;
    setX(null);
    shown = null; log = [];
    if (C.over(st)) settle(); else step();
  }
  function tap(c, b) {
    if (watch || !st.g || shown || st.turn !== 0) return;
    const why = C.explainIllegal(st.hands[0], c, st.trick.length ? st.trick[0].c : null, st.g, st.callDone);
    if (why) { flash(b); return fb(why, 'bad'); }
    put(c);
  }
  const tip = () => {
    if (!st.g) return bidTip && bidTip();
    if (shown || st.turn !== 0) return;
    spendTip();
    const r = C.choose(st, 0);
    cardEl(r.card).classList.add('hint');
    fb(`💡 ${C.cap(C.the(r.card))}: ${r.why}.`, 'tip');
  };
  if (party && party.saved) resume(party.saved); else newDeal();
  return { x, tap, tip };
}
