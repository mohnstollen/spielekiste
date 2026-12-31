// Schafkopf-Tutor: Schafkopf lernen in kleinen Schritten, aufgebaut wie die Schachschule (nutzt auch deren cs-Stile).
// Der Lernfortschritt (Sterne je Lektion) liegt pro Profil unter prog:<profil>:schafkopf.
import * as S from '../storage.js';
import * as C from '../lib/schafkopf-core.js';
import { cardHTML } from '../lib/schafkopf-cards.js';
import { CHAPTERS, SEATS, whyWins, notWinner } from '../lib/schafkopf-lessons.js';
import { shuffle } from '../lib/util.js';

const GID = 'schafkopf';
const progKey = pid => `prog:${pid}:${GID}`;
const loadProg = pid => S.get(progKey(pid), { lessons: {}, best: {} });
const lessonKey = (ch, l) => `${ch.id}/${l.id}`;
const starsOf = (prog, ch) => ch.lessons.reduce((a, l) => a + (prog.lessons[lessonKey(ch, l)] || 0), 0);
const starStr = n => '★'.repeat(n) + '☆'.repeat(3 - n);

/* ---------------- Darstellung ---------------- */
const row = (cards, { label = '', tag = 'span', cls = () => '', values = false, kind = '' } = {}) => `<div class="sk-group ${kind}">${label ? `<div class="sk-label">${label}</div>` : ''}
  <div class="sk-row ${cards.length > 8 ? 'many' : ''}">${cards.map(c => `<div class="sk-slot">${cardHTML(c, cls(c), tag)}${values ? `<small>${C.points(c)}</small>` : ''}</div>`).join('')}</div></div>`;
// Tisch mit vier Plätzen: Du unten, dann im Uhrzeigersinn links, oben, rechts
const tableHTML = (slot, note = () => '') => `<div class="sk-table">${SEATS.map((n, p) => `<div class="sk-seat p${p}"><div class="sk-name">${n}${note(p)}</div>${slot(p)}</div>`).join('')}</div>`;
const EMPTY = '<span class="sk-card empty"></span>';
const trickHTML = (t, tag = 'span') => tableHTML(p => {
  const i = (p - t.lead + 4) % 4;
  return i < t.cards.length ? cardHTML(t.cards[i], '', tag) : EMPTY;
}, p => p === t.lead && t.cards.length ? ' <i>1.</i>' : '');

/* ---------------- Spielmodul ---------------- */
const game = {
  id: GID, name: 'Schafkopf-Tutor', icon: '🐑',
  desc: 'Schafkopf lernen in kleinen Schritten – von den Karten bis zu Sauspiel, Wenz und Solo.',
  help: `<ul><li>Jedes Kapitel besteht aus kurzen Lektionen: erst eine Erklärung, dann Übungen mit Karten.</li>
    <li>Für jede Lektion gibt es bis zu drei Sterne. Fehler und Tipps kosten Sterne – du kannst jede Lektion wiederholen.</li>
    <li>Sind alle Lektionen eines Kapitels geschafft, kommen deine Sterne in die Bestenliste.</li>
    <li>Die Kapitel bauen aufeinander auf. Wer schon etwas kann, darf aber springen.</li>
    <li>Gezeigt werden die üblichen Regeln mit 32 Karten. Viele Runden haben eigene Hausregeln – fragt am Tisch vorher nach.</li></ul>`,
  variantsTitle: 'Kapitel',
  variants: CHAPTERS.map((c, i) => ({ id: c.id, label: `${i + 1} · ${c.title}` })),
  metric: { type: 'points', unit: '★', better: 'high', label: 'Sterne im Kapitel' },
  abandon: () => null,
  variantInfo(vid, pid) {
    const ch = CHAPTERS.find(c => c.id === vid), prog = loadProg(pid);
    const done = ch.lessons.filter(l => prog.lessons[lessonKey(ch, l)]).length;
    if (!done) return `${ch.lessons.length} Lektionen`;
    return `${done === ch.lessons.length ? '✓' : `${done}/${ch.lessons.length}`} · ${starsOf(prog, ch)}/${ch.lessons.length * 3} ★`;
  },

  start(el, ctx) {
    const ch = CHAPTERS.find(c => c.id === ctx.variant) || CHAPTERS[0];
    const chNo = CHAPTERS.indexOf(ch) + 1, pid = ctx.profile.id;
    let prog = loadProg(pid);
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
    const info = () => ctx.setInfo(`${starsOf(prog, ch)}/${ch.lessons.length * 3} ★`);

    /* ---------- Kapitelübersicht ---------- */
    function overview() {
      clearTimers();
      const next = ch.lessons.findIndex(l => !prog.lessons[lessonKey(ch, l)]);
      el.innerHTML = `<div class="cs-ov">
        <p class="muted">${ch.desc}</p>
        ${next >= 0 ? `<button class="btn primary wide" data-l="${next}">▶ ${next ? 'Weiter mit' : 'Los geht’s'}: ${ch.lessons[next].title}</button>`
          : '<p class="cs-done">🎓 Kapitel geschafft! Wiederhole Lektionen, um mehr Sterne zu sammeln.</p>'}
        <ol class="cs-lessons">${ch.lessons.map((l, i) => {
          const st = prog.lessons[lessonKey(ch, l)] || 0;
          return `<li><button data-l="${i}" class="${st ? 'done' : ''} ${i === next ? 'next' : ''}"><span class="n">${st ? '✓' : i + 1}</span>
            <span class="t">${l.title}<small>${l.desc}</small></span><span class="st">${st ? starStr(st) : ''}</span></button></li>`;
        }).join('')}</ol></div>`;
      el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => lesson(+b.dataset.l));
      info();
    }

    /* ---------- Lektion ---------- */
    function lesson(li) {
      clearTimers();
      const L = ch.lessons[li];
      let si = 0, k = 0, mistakes = 0, tipUsed = false, cur = {};
      el.innerHTML = `<div class="cs sk">
        <div class="cs-head"><button class="btn small" data-a="ov" title="Zur Übersicht">☰</button><b>${L.title}</b><div class="cs-bar"><i></i></div></div>
        <div class="cs-prompt"></div>
        <div class="sk-bd"></div>
        <div class="cs-opts"></div>
        <div class="cs-fb" aria-live="polite"></div>
        <div class="cs-btns"><button class="btn" data-a="tip">💡 Tipp</button><button class="btn" data-a="x"></button><button class="btn primary" data-a="next">Weiter ›</button></div>
      </div>`;
      const $ = s => el.querySelector(s);
      const promptEl = $('.cs-prompt'), fbEl = $('.cs-fb'), optsEl = $('.cs-opts'), bd = $('.sk-bd'), bar = $('.cs-bar i');
      const tipBtn = $('[data-a=tip]'), xBtn = $('[data-a=x]'), nextBtn = $('[data-a=next]');
      const rounds = () => L.steps[si].n || 1;
      const advance = () => { if (++k >= rounds()) { k = 0; si++; } run(); };
      $('[data-a=ov]').onclick = overview;
      tipBtn.onclick = () => cur.tip && cur.tip();
      xBtn.onclick = () => cur.x && cur.x();
      nextBtn.onclick = advance;
      bd.onclick = e => { const b = e.target.closest('button[data-c]'); if (b && cur.tap) cur.tap(b.dataset.c, b); };

      const fb = (html, cls = '') => { fbEl.className = 'cs-fb ' + cls; fbEl.innerHTML = html || ''; };
      const ready = html => { if (html != null) fb(html, 'ok'); nextBtn.hidden = false; tipBtn.hidden = true; if (L.steps[si].type !== 'play') cur.tap = null; };
      const miss = html => { mistakes++; fb(html, 'bad'); };
      const spendTip = () => { if (!tipUsed) { tipUsed = true; mistakes++; } };
      const cardEl = c => bd.querySelector(`button[data-c="${c}"]`);
      const flash = b => { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); };
      const setX = (label, primary) => { xBtn.hidden = !label; xBtn.textContent = label || ''; xBtn.className = primary ? 'btn primary' : 'btn'; };
      // Erster Tipp: Hinweistext (falls vorhanden), danach die Karte zeigen
      const tipper = (s, show) => { let lv = s.hint ? 0 : 1; return () => { spendTip(); if (lv++ === 0) fb('💡 ' + s.hint, 'tip'); else show(); }; };

      function run() {
        clearTimers();
        if (si >= L.steps.length) return finish();
        const base = L.steps[si], s = base.gen ? { ...base, ...base.gen(k) } : base;
        bar.style.width = ((si + k / rounds()) / L.steps.length * 100) + '%';
        tipUsed = false; cur = {};
        fb(''); optsEl.innerHTML = ''; optsEl.onclick = null;
        nextBtn.hidden = true; nextBtn.textContent = k + 1 < rounds() ? 'Nächste ›' : 'Weiter ›';
        tipBtn.hidden = false; setX(null);
        promptEl.innerHTML = (s.prompt || s.text || '') + (rounds() > 1 ? ` <small class="muted">${k + 1}/${rounds()}</small>` : '');
        promptEl.classList.toggle('text', s.type === 'intro');
        if (s.type !== 'play') show(s);
        cur = STEP[s.type](s) || {};
        window.scrollTo(0, 0);
      }
      // Zeigt, was der Schritt vorgibt: Tisch, Stich, Kartengruppen, Hand, Auswahl
      function show(s) {
        const okCls = c => s.showOk && s.ok.includes(c) ? 'good' : '', hand = s.choose === 'hand';
        let h = '';
        if (s.seats) h += tableHTML(() => '', p => s.seats[p] ? `<small>${s.seats[p]}</small>` : '').replace('sk-table', 'sk-table seats');
        if (s.trick) h += trickHTML(s.trick, s.type === 'winner' ? 'button' : 'span');
        (s.groups || []).forEach(g => { h += row(g.cards, g); });
        if (s.hand) h += row(s.hand, { label: 'Deine Karten', tag: hand ? 'button' : 'span', cls: okCls, kind: 'hand' });
        if (s.choose && !hand) h += row(s.choose, { label: s.chooseLabel, tag: 'button' });
        bd.innerHTML = h;
        bd.hidden = !h;
      }
      const right = (s, msg) => {
        if (s.quick && k + 1 < rounds()) { cur.tap = null; tipBtn.hidden = true; fb('Richtig!', 'ok'); later(advance, 750); } else ready(msg);
      };

      const STEP = {
        intro() { tipBtn.hidden = true; nextBtn.hidden = false; },

        pick(s) {
          return {
            tap(c, b) {
              if (s.ok.includes(c)) { b.classList.add('good'); return right(s, s.success || 'Richtig!'); }
              flash(b); b.classList.add('bad'); later(() => b.classList.remove('bad'), 900);
              miss(s.wrong ? s.wrong(c) : 'Das ist nicht die richtige Karte.');
            },
            tip: tipper(s, () => { cardEl(s.ok[0]).classList.add('hint'); fb('💡 Diese Karte ist es.', 'tip'); })
          };
        },

        winner(s) {
          const { cards } = s.trick, w = cards[C.winnerIdx(cards, s.g)], p = (s.trick.lead + cards.indexOf(w)) % 4;
          return STEP.pick({ ...s, ok: [w], wrong: c => notWinner(c, cards, s.g), success: `${whyWins(cards, s.g)} Der Stich geht an <b>${p ? SEATS[p] : 'dich'}</b>.` });
        },

        sort(s) {
          let n = 0;
          return {
            tap(c, b) {
              if (b.classList.contains('good')) return;
              if (c !== s.ok[n]) { flash(b); return miss(s.wrong(c)); }
              b.classList.remove('hint'); b.classList.add('good');
              b.insertAdjacentHTML('beforeend', `<span class="sk-no">${++n}</span>`);
              fb('');
              if (n < s.ok.length) return;
              bd.innerHTML = row(s.ok, { label: 'Die richtige Reihenfolge', cls: () => 'good' });
              ready('Alles in der richtigen Reihenfolge!');
            },
            tip: tipper(s, () => { cardEl(s.ok[n]).classList.add('hint'); fb('💡 Diese Karte kommt als Nächste.', 'tip'); })
          };
        },

        mark(s) {
          const ok = new Set(s.ok), sel = new Set(), all = s.choose === 'hand' ? s.hand : s.choose;
          let tries = 0;
          promptEl.innerHTML += ' <small class="muted">· Danach auf „Prüfen“ tippen.</small>';
          setX('✔ Prüfen', true);
          const diff = () => [all.filter(c => sel.has(c) && !ok.has(c)), all.filter(c => ok.has(c) && !sel.has(c))];
          return {
            tap(c, b) {
              b.classList.remove('bad', 'hint');
              if (sel.has(c)) sel.delete(c); else sel.add(c);
              b.classList.toggle('on', sel.has(c));
              b.setAttribute('aria-pressed', sel.has(c));
            },
            x() {
              const [wrong, missing] = diff();
              if (!wrong.length && !missing.length) {
                setX(null);
                ok.forEach(c => { cardEl(c).classList.remove('on'); cardEl(c).classList.add('good'); });
                return ready(tries ? 'Jetzt stimmt alles!' : 'Perfekt – alles richtig!');
              }
              const last = ++tries >= 3;
              wrong.forEach(c => cardEl(c).classList.add('bad'));
              const count = missing.length && (missing.length === 1 ? 'Eine Karte fehlt noch.' : `${missing.length} Karten fehlen noch.`);
              miss([wrong.length && s.wrong(wrong[0]), !last && count, last && 'Grün umrandet siehst du die Lösung.'].filter(Boolean).join(' '));
              if (!last) return;
              setX(null);
              ok.forEach(c => { cardEl(c).classList.remove('on'); cardEl(c).classList.add('good'); });
              ready(null);
            },
            tip: tipper(s, () => {
              const [wrong, missing] = diff(), c = missing[0] || wrong[0];
              if (!c) return fb('💡 Sieht gut aus – tippe auf „Prüfen“.', 'tip');
              cardEl(c).classList.add('hint');
              fb(missing.length ? '💡 Diese Karte gehört dazu.' : '💡 Diese Karte gehört nicht dazu.', 'tip');
            })
          };
        },

        quiz(s) {
          optsEl.innerHTML = s.options.map((o, i) => `<button class="btn" data-o="${i}">${o}</button>`).join('');
          let answered = false;
          optsEl.onclick = e => {
            const b = e.target.closest('[data-o]');
            if (!b || answered || b.disabled) return;
            answered = true;
            optsEl.querySelector(`[data-o="${s.answer}"]`).classList.add('good');
            if (+b.dataset.o === s.answer) ready(s.explain);
            else { b.classList.add('bad'); miss(s.explain); ready(null); }
          };
          if (s.options.length < 3) { tipBtn.hidden = true; return; }
          // Tipp: eine falsche Antwort ausblenden (die letzten beiden bleiben stehen)
          return { tip() {
            const w = [...optsEl.querySelectorAll('[data-o]')].filter(b => +b.dataset.o !== s.answer && !b.disabled);
            if (w.length < 2) return;
            spendTip(); w[0].disabled = true;
          } };
        },

        play: s => playRound(s)
      };

      /* ---------- Ganze Runde ---------- */
      // s.role: 'watch' zuschauen, 'player' eigenes Spiel, 'against' gegen einen Alleinspieler, 'free' mit Ansagen
      // s.game: eigene Spielart bei 'player' (Vorgabe 'sau'); s.all: Bei den Ansagen sind auch Wenz und Solo erlaubt
      function playRound(s) {
        const watch = s.role === 'watch', mode = s.game || 'sau';
        const plan = h => s.all || s.role === 'against' ? C.bestGame(h) : C.goodSauspiel(h) ? { t: 'sau', call: C.bestCall(h) } : null;
        const OWN = { sau: C.goodSauspiel, wenz: C.goodWenz, solo: C.goodSolo };
        let view = null;                                      // Spielart, nach der die Hand vor der Ansage sortiert ist
        let st, log = [], shown = null, picked = false, settled = false, bidTip = null, high = null;       // shown = fertiger Stich, der noch auf dem Tisch liegt
        const who = p => watch && !p ? 'Platz „Du“' : SEATS[p];
        const role = p => {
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
          const { player: p, g } = st;
          let t = (p || watch ? `${who(p)} spielt` : 'Du spielst') +
            (g.call ? ` auf <b>${C.CALL_NAME[g.call]}</b> (${C.SUIT_NAME[g.call]}-Sau).` : ` ${g.t === 'wenz' ? 'einen' : 'ein'} <b>${C.gameName(g)}</b>.`);
          if (!g.call) t += ` <small class="muted">Trumpf: ${g.t === 'wenz' ? 'nur die vier Unter' : `Ober, Unter und ${C.SUIT_NAME[g.suit]}`}.</small>`;
          if (!watch && p) t += !g.call ? ' Ihr anderen drei spielt zusammen.' : st.partner === 0 ? ' Du hast die Rufsau – hilf dem Spieler!' : ' Du bist Gegner des Spielers.';
          promptEl.innerHTML = t;
        };
        const begin = () => { title(); tipBtn.hidden = watch; optsEl.innerHTML = ''; log = []; step(); };

        function newDeal() {
          clearTimers();
          for (;;) {
            const d = shuffle(C.DECK.slice()), hands = [0, 1, 2, 3].map(p => d.slice(p * 8, p * 8 + 8)), dealer = Math.floor(Math.random() * 4);
            const plans = hands.map(plan), solo = plans.findIndex((g, p) => p && g && g.t !== 'sau');
            if (s.role === 'player') { if (!OWN[mode](hands[0])) continue; }
            else if (s.role === 'against') { if (solo < 0) continue; }
            else if (!plans.some(Boolean)) continue;       // Runden, in denen alle passen, sind zum Lernen langweilig
            st = Object.assign(C.newRound(hands, C.next(dealer)), { dealer, bids: {}, solo });
            break;
          }
          shown = null; picked = false; settled = false; high = null; view = null; bidTip = null; log = []; fb(''); optsEl.innerHTML = ''; nextBtn.hidden = true; setX(null);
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
            fb('Alle sagen „Weiter“ – es wird zusammengeworfen und neu gegeben.');
            tipBtn.hidden = true;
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
          const h = st.hands[0], max = s.all ? 3 : 1, kinds = ['sau', 'wenz', 'solo'].filter(t => C.RANG[t] >= min && C.RANG[t] <= max && (t !== 'sau' || C.callable(h).length));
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
          const r = C.result(st), mine = st.player === 0 || st.partner === 0, won = r.won === mine;
          const names = C.team(st).map(p => p || watch ? who(p) : 'Du'), alone = names.length === 1;
          const head = watch ? `${alone ? 'Der Alleinspieler' : 'Die Spielerpartei'} ${r.won ? 'gewinnt' : 'verliert'}.` : won ? '🎉 Gewonnen!' : 'Diesmal hat es nicht gereicht.';
          const items = [`${st.g.t === 'sau' ? 'Sauspiel' : C.gameName(st.g)} ${r.base}`, r.schneider && 'Schneider 10', r.schwarz && 'Schwarz 10', r.run && `${r.run} Laufende ${r.run * 10}`].filter(Boolean);
          bd.innerHTML = tableHTML(p => `<b class="sk-pts">${st.pts[p]}</b>`, role).replace('sk-table', 'sk-table seats');
          setX('↺ Neue Runde');
          ready(`<b>${head}</b><br>${names.join(' und ')} ${!alone ? 'haben zusammen' : st.player || watch ? 'hat' : 'hast'} <b>${r.pts}</b> von 120 Augen, die Gegner ${120 - r.pts}.<br><span class="small">Tarif: ${items.join(' + ')}${items.length > 1 ? ` = ${r.value}` : ''} Cent ${alone ? 'je Gegner' : 'je Verlierer'}</span>`);
          if (!watch && !won) fbEl.className = 'cs-fb tip';
          settled = true;
        }
        function x() {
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
        newDeal();
        return { x, tap, tip };
      }

      function finish() {
        const stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1, key = lessonKey(ch, L);
        prog = loadProg(pid);
        const before = prog.lessons[key] || 0, wasComplete = ch.lessons.every(l => prog.lessons[lessonKey(ch, l)]);
        if (stars > before) prog.lessons[key] = stars;
        const total = starsOf(prog, ch), complete = ch.lessons.every(l => prog.lessons[lessonKey(ch, l)]);
        const improved = complete && total > (prog.best[ch.id] || 0);
        if (improved) prog.best[ch.id] = total;
        S.set(progKey(pid), prog);
        info();
        const nextL = li + 1 < ch.lessons.length ? li + 1 : null;
        el.innerHTML = `<div class="cs-end">
          <div class="cs-stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="animation-delay:${i * .15}s">★</span>`).join('')}</div>
          <h2>${['', 'Geschafft!', 'Gut gemacht!', 'Perfekt!'][stars]}</h2>
          <p class="muted">${mistakes ? `${mistakes}× Fehler oder Tipp` : 'Ohne Fehler und ohne Tipp!'}</p>
          ${before && stars > before ? '<p class="hl">Neuer Bestwert für diese Lektion!</p>' : ''}
          ${stars < 3 ? '<p class="muted small">Wiederhole die Lektion für mehr Sterne.</p>' : ''}
          ${nextL !== null ? `<button class="btn primary wide" data-a="nextl">Weiter: ${ch.lessons[nextL].title} ›</button>` : ''}
          <div class="tools"><button class="btn" data-a="again">↺ Nochmal</button><button class="btn" data-a="ov">☰ Übersicht</button></div></div>`;
        const b = s => el.querySelector(s);
        if (nextL !== null) b('[data-a=nextl]').onclick = () => lesson(nextL);
        b('[data-a=again]').onclick = () => lesson(li);
        b('[data-a=ov]').onclick = overview;
        if (improved) ctx.finish({ won: true, value: total, delay: 1300, title: wasComplete ? '⭐ Mehr Sterne!' : '🎓 Kapitel geschafft!',
          detail: `Kapitel ${chNo}: ${ch.title}` });
      }

      run();
    }

    overview();
    return { destroy() { clearTimers(); } };
  }
};
export default game;
