// Tarif und Hausregeln für freie Schafkopf-Partien. Die letzte Einstellung liegt pro Profil unter prog:<profil>:schafkopf-regeln.
import * as S from '../storage.js';
import { TARIF } from './schafkopf-core.js';

export const STANDARD = { tarif: TARIF, pass: 'neu', kontra: false, wenz: true };
const MAX = 1000;
const FIELDS = [['sau', 'Sauspiel'], ['wenz', 'Wenz'], ['solo', 'Solo'], ['ramsch', 'Ramsch'], ['schneider', 'Schneider'], ['schwarz', 'Schwarz'], ['run', 'je Laufender']];
const PRESETS = [
  ['Klein', { sau: 10, wenz: 20, solo: 20, ramsch: 10, schneider: 5, schwarz: 5, run: 5 }],
  ['Standard', TARIF],
  ['Groß', { sau: 50, wenz: 100, solo: 100, ramsch: 50, schneider: 20, schwarz: 20, run: 20 }]
];
const PASS = [
  ['neu', 'Neu geben', 'Zusammenwerfen, derselbe Geber gibt noch einmal.'],
  ['doppelt', 'Doppelrunde', 'Es wird neu gegeben, und die nächste gespielte Runde zählt doppelt.'],
  ['ramsch', 'Ramsch', 'Jeder spielt für sich, Trumpf wie beim Sauspiel. Wer die meisten Augen hat, zahlt an die anderen. Wer alle acht Stiche macht, gewinnt gegen alle.'],
  ['muss', 'Der Alte muss', 'Wer den Eichel-Ober hat, muss ein Sauspiel spielen. Kann er keine Sau rufen, wird neu gegeben.']
];

// Ergänzt fehlende und verwirft unsinnige Werte
export function clean(r) {
  r = r || {};
  const amount = (v, def) => { const n = Math.round(Number(v)); return v !== '' && v != null && Number.isFinite(n) ? Math.min(MAX, Math.max(0, n)) : def; };
  return {
    tarif: Object.fromEntries(FIELDS.map(([k]) => [k, amount((r.tarif || {})[k], TARIF[k])])),
    pass: PASS.some(p => p[0] === r.pass) ? r.pass : 'neu',
    kontra: !!r.kontra, wenz: r.wenz !== false
  };
}
const sameTarif = (a, b) => FIELDS.every(([k]) => a[k] === b[k]);
// Der Ramsch-Betrag spielt nur eine Rolle, wenn Ramsch gespielt wird
export const isStandard = r => {
  const c = clean(r);
  return c.pass === 'neu' && !c.kontra && c.wenz && sameTarif({ ...c.tarif, ramsch: TARIF.ramsch }, TARIF);
};
const shown = (k, r) => (k !== 'ramsch' || r.pass === 'ramsch') && (k !== 'wenz' || r.wenz);

export function summary(rules) {
  const r = clean(rules), pass = PASS.find(p => p[0] === r.pass);
  return `<table class="cs-values sk-rules">${FIELDS.filter(([k]) => shown(k, r)).map(([k, l]) => `<tr><td>${l}</td><td>${r.tarif[k]} Cent</td></tr>`).join('')}</table>
    <p><b>Alle sagen „Weiter“:</b> ${pass[1]}</p><p><b>Kontra und Re:</b> ${r.kontra ? 'ja' : 'nein'}</p><p><b>Wenz:</b> ${r.wenz ? 'ja' : 'nein'}</p>`;
}

// Formular im Startbildschirm; done(regeln) startet die Partie
export function editor(box, pid, done) {
  const key = `prog:${pid}:schafkopf-regeln`;
  let r = clean(S.get(key));
  box.className = 'sk-setup';
  box.innerHTML = `
    <button class="btn primary wide" data-r="go">▶ Partie starten</button>
    <section class="card"><h3>Tarif in Cent</h3>
      <div class="chips">${PRESETS.map(([l], i) => `<button class="chip" data-preset="${i}">${l}</button>`).join('')}</div>
      ${FIELDS.map(([k, l]) => `<label class="sk-field" data-f="${k}"><span>${l}</span><input type="number" inputmode="numeric" min="0" max="${MAX}" step="5" data-t="${k}"></label>`).join('')}
    </section>
    <section class="card"><h3>Hausregeln</h3>
      <label class="sk-field"><span>Alle sagen „Weiter“</span><select data-r="pass">${PASS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <p class="muted small" data-r="passinfo"></p>
      <label class="sk-field"><span>Kontra und Re<small>Vor dem ersten Stich dürfen die Gegner Kontra sagen, der Spieler darauf Re. Beides verdoppelt.</small></span><input type="checkbox" data-r="kontra"></label>
      <label class="sk-field"><span>Wenz erlaubt</span><input type="checkbox" data-r="wenz"></label>
    </section>
    <p class="muted small center" data-r="note"></p>`;
  const q = n => box.querySelector(`[data-r=${n}]`), inputs = [...box.querySelectorAll('[data-t]')];
  function show(fields = true) {
    if (fields) inputs.forEach(i => { i.value = r.tarif[i.dataset.t]; });
    q('pass').value = r.pass; q('kontra').checked = r.kontra; q('wenz').checked = r.wenz;
    q('passinfo').textContent = PASS.find(p => p[0] === r.pass)[2];
    box.querySelectorAll('[data-f]').forEach(l => { l.hidden = !shown(l.dataset.f, r); });
    box.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('on', sameTarif(PRESETS[+b.dataset.preset][1], r.tarif)));
    q('note').textContent = isStandard(r) ? 'Standardregeln: Dein Ergebnis zählt für die Bestenliste.' : 'Mit eigenem Tarif oder eigenen Regeln kommt das Ergebnis nicht in die Bestenliste, die Partie zählt aber für deine Statistik.';
  }
  const update = (change, fields) => { r = clean({ ...r, ...change }); S.set(key, r); show(fields); };
  inputs.forEach(i => {
    i.oninput = () => update({ tarif: { ...r.tarif, [i.dataset.t]: i.value } }, false);
    i.onblur = () => show();             // leere oder zu große Eingaben durch den gültigen Wert ersetzen
  });
  q('pass').onchange = () => update({ pass: q('pass').value });
  q('kontra').onchange = () => update({ kontra: q('kontra').checked });
  q('wenz').onchange = () => update({ wenz: q('wenz').checked });
  box.querySelectorAll('[data-preset]').forEach(b => { b.onclick = () => update({ tarif: { ...PRESETS[+b.dataset.preset][1] } }); });
  q('go').onclick = () => done(r);
  show();
}
