// Erzeugt Kreuzworträtsel im Hintergrund, damit die Seite nicht stockt.
// Nachricht: {id, w, h, seed, level, umlauts, solutionWord} → {id, puzzle} (puzzle = null, wenn nichts gefunden)
import { WORDS } from './crossword-words.js';
import { preparePool, generate } from './crossword-core.js';

const pools = new Map();
self.onmessage = e => {
  const { id, w, h, seed, level, umlauts, solutionWord } = e.data;
  try {
    const k = [level, umlauts, w, h].join('|');
    if (!pools.has(k)) pools.set(k, preparePool(WORDS, { level, umlauts, w, h }));
    self.postMessage({ id, puzzle: generate(pools.get(k), { w, h, seed, level, solutionWord }) });
  } catch (err) { self.postMessage({ id, error: String(err) }); }
};
