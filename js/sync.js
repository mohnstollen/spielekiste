// Familien-Abgleich mit dem Spielekiste-Dienst auf dem Heimserver (server/spielekiste_sync.py).
// Ergebnisse landen zuerst im Postausgang und werden abgeglichen, sobald der Dienst erreichbar ist.
// Profile gleichen Namens auf verschiedenen Geräten gelten als dieselbe Person.
import * as S from './storage.js';
import { hashSeed } from './lib/util.js';

const CFG = 'sync:config', OUT = 'sync:outbox', EV = 'sync:events', ST = 'sync:state';
const INTERVAL = 5 * 60 * 1000, TIMEOUT = 15000, KEEP_DAILY_DAYS = 40, KEEP_SCORES = 6000;
let running = null, soonTimer = null, onChange = () => {}, connecting = false;

export const config = () => S.get(CFG, null);
export const state = () => S.get(ST, { last: null, error: null, cursor: 0 });
export const pending = () => S.get(OUT, []).length;
export const playerKey = name => String(name || '').trim().toLowerCase();
const uid = (...parts) => { const s = parts.join('|'); return hashSeed(s).toString(16).padStart(8, '0') + hashSeed('x' + s).toString(16).padStart(8, '0'); };

export function scoreEvent(player, game, variant, e) {
  return { uid: uid('s', playerKey(player), game, variant, e.value, e.date), kind: 'score', player, game, variant, value: e.value, detail: e.detail || '', date: e.date };
}
export function dailyEvent(player, game, variant, day, r) {
  return { uid: uid('d', playerKey(player), game, day), kind: 'daily', player, game, variant, day, value: r.failed ? null : r.value, failed: !!r.failed, detail: r.detail || '', date: r.t || Date.now() };
}

export function queue(events) {
  if (!config()) return;
  const out = S.get(OUT, []), have = new Set(out.map(e => e.uid));
  for (const e of [].concat(events)) if (!have.has(e.uid)) { out.push(e); have.add(e.uid); }
  S.set(OUT, out.slice(-5000));
  soon();
}
export function soon(ms = 1500) { clearTimeout(soonTimer); soonTimer = setTimeout(() => sync(), ms); }

function merge(events) {
  if (!events.length) return 0;
  const all = S.get(EV, []), have = new Set(all.map(e => e.uid));
  let added = 0;
  for (const e of events) if (!have.has(e.uid)) { all.push(e); have.add(e.uid); added++; }
  const limit = new Date(Date.now() - KEEP_DAILY_DAYS * 86400000).toISOString().slice(0, 10);
  const daily = all.filter(e => e.kind === 'daily' && e.day >= limit), scores = all.filter(e => e.kind === 'score').slice(-KEEP_SCORES);
  S.set(EV, [...scores, ...daily]);
  return added;
}

async function post(c, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(c.url + '/api/sync', { method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'X-Familiencode': c.code }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(res.status === 403 ? 'Familiencode wird vom Server nicht akzeptiert'
      : res.status === 429 ? 'Zu viele Fehlversuche – bitte später erneut' : `Fehler vom Server (${res.status})`);
    return await res.json();
  } finally { clearTimeout(t); }
}
const reason = e => e.name === 'AbortError' ? 'Der Server antwortet nicht' : e instanceof TypeError ? 'Server nicht erreichbar' : e.message;

// Abgleich: Postausgang hochladen, neue Ereignisse der Familie holen
export function sync() {
  const c = config();
  if (!c) return Promise.resolve(null);
  if (running) return running;
  running = (async () => {
    const st = state();
    let added = 0;
    try {
      for (let round = 0; round < 20; round++) {
        const batch = S.get(OUT, []).slice(0, 1000);
        const d = await post(c, { device: c.device, since: st.cursor, events: batch });
        const sent = new Set(batch.map(e => e.uid));
        S.set(OUT, S.get(OUT, []).filter(e => !sent.has(e.uid)));
        added += merge(d.events || []);
        st.cursor = d.cursor;
        if (!d.more && !S.get(OUT, []).length) break;
      }
      st.last = Date.now(); st.error = null;
    } catch (e) { st.error = reason(e); }
    if (config()) S.set(ST, st);
    running = null;
    if (!connecting) onChange(st, added);
    return st;
  })();
  return running;
}

// Verbinden: Adresse prüfen, Dienst anpingen, vorhandene Ergebnisse einreihen, ersten Abgleich machen
export async function connect(url, code, existing) {
  url = String(url || '').trim().replace(/\/+$/, '');
  code = String(code || '').trim();
  if (!url || !code) return 'Bitte Adresse und Familiencode angeben.';
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url);
  if (location.protocol === 'https:' && /^http:/i.test(url) && !local) return 'Der Dienst muss per HTTPS erreichbar sein (https://…). Browser blockieren sonst die Verbindung.';
  if (code.length < 8) return 'Der Familiencode hat mindestens 8 Zeichen.';
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
    const res = await fetch(url + '/api/ping', { signal: ctl.signal });
    clearTimeout(t);
    const d = await res.json();
    if (!d.ok) throw new Error('Unerwartete Antwort – ist das der Spielekiste-Dienst?');
  } catch (e) { return reason(e) === 'Server nicht erreichbar' ? 'Server nicht erreichbar. Stimmt die Adresse, und läuft der Dienst?' : reason(e); }
  const old = config();
  connecting = true;
  S.set(CFG, { url, code, device: (old && old.device) || Math.random().toString(36).slice(2, 10) });
  S.set(ST, { last: null, error: null, cursor: 0 });
  S.set(EV, []);
  queue(existing || []);
  clearTimeout(soonTimer);
  const st = await sync();
  connecting = false;
  if (st && st.error && /Familiencode/.test(st.error)) { disconnect(); return st.error; }
  return null;
}
export function disconnect() {
  clearTimeout(soonTimer);
  [CFG, OUT, EV, ST].forEach(k => S.del(k));
}

// Abfragen für die Anzeige (abgeglichene Ereignisse plus eigener Postausgang)
function all() {
  const seen = new Set(), out = [];
  for (const e of [...S.get(EV, []), ...S.get(OUT, [])]) if (!seen.has(e.uid)) { seen.add(e.uid); out.push(e); }
  return out;
}
export const familyScores = (game, variant) => all().filter(e => e.kind === 'score' && e.game === game && e.variant === variant);
export const familyDaily = (game, day) => all().filter(e => e.kind === 'daily' && e.game === game && e.day === day);

// Automatisch abgleichen: beim Start, beim Zurückkehren in die App, wenn das Netz wieder da ist, alle 5 Minuten
export function start(changed) {
  onChange = changed || onChange;
  sync();
  setInterval(() => { if (!document.hidden && config()) sync(); }, INTERVAL);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && config()) soon(300); });
  window.addEventListener('online', () => { if (config()) soon(300); });
}
