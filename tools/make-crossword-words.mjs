// Erzeugt js/lib/crossword-words.js aus der Wortdatenbank von raetsel-zum-ausdrucken.de.
//
// Daten: https://raetsel-zum-ausdrucken.de/daten/ (SQLite, zstd-gepackt), Lizenz CC BY-SA 4.0.
// Grundlage: OpenThesaurus.de (Synonyme), wordfreq (Geläufigkeit).
//
// Aufruf (Node 22.15 oder neuer, ohne weitere Pakete):
//   curl -O https://raetsel-zum-ausdrucken.de/daten/2612.sqlite.zst
//   node tools/make-crossword-words.mjs 2612.sqlite.zst
//
// Ausgabe: je Wort [Raster-Schreibweise mit Ä/Ö/Ü, Geläufigkeit, 'Hinweis|Hinweis|…'],
// nach Geläufigkeit absteigend sortiert. Hinweise ebenfalls nach Geläufigkeit sortiert.

import { readFileSync, writeFileSync } from 'node:fs';
import { zstdDecompressSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('Aufruf: node tools/make-crossword-words.mjs <datei.sqlite.zst | datei.sqlite>'); process.exit(1); }

let dbFile = src;
if (src.endsWith('.zst')) {
  dbFile = join(tmpdir(), 'crossword-words.sqlite');
  writeFileSync(dbFile, zstdDecompressSync(readFileSync(src)));
}
const db = new DatabaseSync(dbFile, { readOnly: true });
const meta = Object.fromEntries(db.prepare('SELECT key, value FROM meta').all().map(r => [r.key, r.value]));

const MAX_CLUES = 4;        // Hinweise je Wort
const MAX_CLUE_LEN = 28;    // längere Hinweise passen schlecht in die Druckliste
const MIN_LEN = 3, MAX_LEN = 13;

const ascii = s => s.toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/ẞ/g, 'SS');

// Hinweis taugt nicht, wenn er das Wort verrät: enthält es, steckt darin oder hat denselben Wortanfang.
function revealing(word, clue) {
  const a = ascii(word), b = ascii(clue).replace(/[^A-Z]/g, '');
  if (!b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
  return p >= Math.min(4, Math.min(a.length, b.length) - 1);
}

const words = db.prepare(`
  SELECT w.id, w.surface, w.score FROM cw_word c JOIN word w ON w.id = c.word_id
  ORDER BY w.score DESC, w.surface`).all();
const cluesOf = db.prepare(`
  SELECT w.surface, w.score FROM clue c JOIN word w ON w.id = c.clue_id
  WHERE c.word_id = ? ORDER BY w.score DESC, w.surface`);

const out = [];
const seen = new Set();
let dropped = 0;
for (const w of words) {
  const grid = w.surface.toUpperCase();           // ß wird dabei zu SS
  if (!/^[A-ZÄÖÜ]+$/.test(grid)) { dropped++; continue; }
  const len = ascii(grid).length;
  if (len < MIN_LEN || len > MAX_LEN || seen.has(grid)) { dropped++; continue; }
  const clues = [];
  for (const c of cluesOf.all(w.id)) {
    const t = c.surface.trim();
    if (t.length > MAX_CLUE_LEN || /[0-9|]/.test(t) || revealing(grid, t)) continue;
    if (clues.some(x => x.toLowerCase() === t.toLowerCase())) continue;
    clues.push(t);
    if (clues.length >= MAX_CLUES) break;
  }
  if (!clues.length) { dropped++; continue; }
  seen.add(grid);
  out.push([grid, w.score, clues.join('|')]);
}

const header = `// Wörter und Hinweise für das Kreuzworträtsel – erzeugt mit tools/make-crossword-words.mjs, nicht von Hand ändern.
// Quelle: raetsel-zum-ausdrucken.de (Datenstand ${meta.dump_date}), Wortdaten © OpenThesaurus-Mitwirkende
// (https://www.openthesaurus.de), Geläufigkeit aus wordfreq.
// Lizenz dieser Datei: CC BY-SA 4.0 – https://creativecommons.org/licenses/by-sa/4.0/deed.de
// Veränderungen (Auswahl, gefilterte Hinweise): Spielekiste.
// Format: [Wort in Großbuchstaben mit Ä/Ö/Ü, Geläufigkeit (300–650), 'Hinweis|Hinweis|…']
export const SOURCE = ${JSON.stringify({ date: meta.dump_date, license: 'CC BY-SA 4.0' })};
export const WORDS = [
`;
const body = out.map(r => JSON.stringify(r)).join(',\n');
const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'js', 'lib', 'crossword-words.js');
writeFileSync(target, header + body + '\n];\n');
console.log(`${out.length} Wörter geschrieben (${dropped} verworfen) → ${target}`);
