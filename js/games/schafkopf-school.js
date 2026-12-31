// Schafkopf-Tutor: Schafkopf lernen in kleinen Schritten, aufgebaut wie die Schachschule (nutzt auch deren cs-Stile).
// Der Lernfortschritt (Sterne je Lektion) liegt pro Profil unter prog:<profil>:schafkopf.
import * as S from '../storage.js';
import * as C from '../lib/schafkopf-core.js';
import { CHAPTERS, SEATS, whyWins, notWinner } from '../lib/schafkopf-lessons.js';
import { row, tableHTML, trickHTML, playRound } from '../lib/schafkopf-table.js';

const GID = 'schafkopf';
const progKey = pid => `prog:${pid}:${GID}`;
const loadProg = pid => S.get(progKey(pid), { lessons: {}, best: {} });
const lessonKey = (ch, l) => `${ch.id}/${l.id}`;
const starsOf = (prog, ch) => ch.lessons.reduce((a, l) => a + (prog.lessons[lessonKey(ch, l)] || 0), 0);
const starStr = n => '★'.repeat(n) + '☆'.repeat(3 - n);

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

        play: s => playRound({ bd, promptEl, fbEl, optsEl, tipBtn, nextBtn, setX, fb, ready, miss, spendTip, flash, cardEl, later, clearTimers }, s)
      };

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
