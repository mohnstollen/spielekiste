// Bayerisches Blatt als eigene SVG-Zeichnungen (Eichel, Gras, Herz, Schellen).
import { name, RANK_NAME } from './schafkopf-core.js';

// Farbzeichen in einem Feld von −10 bis 10
const SIGN = {
  E: '<path d="M0-10v4" stroke="#4d6b2a" stroke-width="2" stroke-linecap="round"/><path d="M-6-1C-6 6-2 8 0 10 2 8 6 6 6-1z" fill="#c98a2b" stroke="#7a4c12" stroke-width=".8"/><path d="M-7.5 0C-7.5-5-4-7 0-7s7.5 2 7.5 7z" fill="#5d8234" stroke="#3b5520" stroke-width=".8"/>',
  G: '<path d="M0 4v6" stroke="#2c6b30" stroke-width="2" stroke-linecap="round"/><path d="M0-10C3-5 9-3 9 2 9 7 3 8 0 5-3 8-9 7-9 2-9-3-3-5 0-10z" fill="#3f9142" stroke="#225c27" stroke-width=".8"/><path d="M0-6V5M0 0l4-2M0 0l-4-2" stroke="#225c27" stroke-width=".8" fill="none"/>',
  H: '<path d="M0 9C-4 5-9 1-9-4c0-5 7-6 9-1 2-5 9-4 9 1 0 5-5 9-9 13z" fill="#d3302f" stroke="#8d1717" stroke-width=".8"/>',
  S: '<circle r="8.5" fill="#eeb52c" stroke="#8c5f08" stroke-width=".9"/><path d="M-8.4-1.5h16.8v3H-8.4z" fill="#c8402f"/><path d="M0 2v4" stroke="#6b4705" stroke-width="1.4"/><circle cy="6" r="1.3" fill="#6b4705"/><circle cy="-9" r="1.4" fill="#8c5f08"/>'
};
const COAT = { E: '#8a5a24', G: '#2f7a3a', H: '#b32b2b', S: '#c98d13' };
const at = (s, x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${SIGN[s]}</g>`;
export const suitSVG = s => `<svg class="sk-suit" viewBox="-11 -11.5 22 22.5" aria-hidden="true">${SIGN[s]}</svg>`;

const PIPS = {
  7: [[32, 50], [32, 84], [32, 118], [68, 50], [68, 84], [68, 118], [50, 67]],
  8: [[32, 50], [32, 84], [32, 118], [68, 50], [68, 84], [68, 118], [50, 67], [50, 101]],
  9: [[32, 46], [32, 72], [32, 98], [32, 124], [68, 46], [68, 72], [68, 98], [68, 124], [50, 85]],
  Z: [[32, 46], [32, 72], [32, 98], [32, 124], [68, 46], [68, 72], [68, 98], [68, 124], [50, 59], [50, 111]]
};
// Ober (Zeichen oben, Hut mit Feder), Unter (Zeichen unten, Kappe), König (Krone, zwei Zeichen oben)
function figure(s, r) {
  const col = COAT[s], x = r === 'K' ? 50 : r === 'O' ? 42 : 40, dy = r === 'U' ? -8 : 0;
  const body = `<path d="M${x - 25} 140c0-28 6-46 25-46s25 18 25 46z" transform="translate(0 ${dy})" fill="${col}"/><path d="M${x - 8} ${95 + dy}l8 12 8-12z" fill="#fff"/><path d="M${x} ${108 + dy}v30" stroke="#fff" stroke-width="2.5" stroke-dasharray="2.5 5"/>`;
  const head = `<circle cx="${x}" cy="${80 + dy}" r="14" fill="#f3cfa6" stroke="#8a6238"/><circle cx="${x - 5}" cy="${79 + dy}" r="1.6" fill="#333"/><circle cx="${x + 5}" cy="${79 + dy}" r="1.6" fill="#333"/>`;
  if (r === 'K') return body + head + `<path d="M36 82c0 20 28 20 28 0-5 6-23 6-28 0z" fill="#8c7a68"/><path d="M34 71l-3-22 11 10 8-14 8 14 11-10-3 22z" fill="#eeb52c" stroke="#8c5f08" stroke-linejoin="round"/>` + at(s, 21, 48, 1.15) + at(s, 79, 48, 1.15);
  const smile = `<path d="M${x - 5} ${85 + dy}q5 4 10 0" stroke="#333" stroke-width="1.4" fill="none"/>`;
  if (r === 'O') return body + head + smile + `<path d="M22 73h40l-7-5c-1-14-25-14-26 0z" fill="#3b332b"/><path d="M53 66c4-12 12-15 18-14-2 8-8 14-18 14z" fill="${col}"/>` + at(s, 76, 30, 1.9);
  return body + head + smile + `<path d="M26 ${72 + dy}c0-18 28-18 28 0z" fill="${col}" stroke="#fff"/><circle cx="40" cy="${57 + dy}" r="3.5" fill="#eeb52c"/>` + at(s, 76, 118, 1.9);
}
function face(c) {
  const [s, r] = c;
  if (PIPS[r]) return PIPS[r].map(([x, y]) => at(s, x, y, 1.15)).join('');
  if (r === 'A') return at(s, 50, 58, 2.5) + at(s, 50, 112, 2.5) + '<path d="M22 85h56" stroke="#b89a5e" stroke-width="2"/>';
  return figure(s, r);
}
export const cardSVG = c => `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="9" fill="#fffdf6" stroke="#a89f8c" stroke-width="2"/>${face(c)}<text x="8" y="27" font-size="25" font-weight="700" fill="${c[0] === 'H' ? '#b32b2b' : '#2a2620'}">${'KOUA'.includes(c[1]) ? c[1] : RANK_NAME[c[1]]}</text></svg>`;
export const cardHTML = (c, cls = '', tag = 'button') => `<${tag} class="sk-card ${cls}" data-c="${c}" ${tag === 'button' ? '' : 'role="img" '}aria-label="${name(c)}" title="${name(c)}">${cardSVG(c)}</${tag}>`;
