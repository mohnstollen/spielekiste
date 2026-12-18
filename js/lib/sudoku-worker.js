// Erzeugt Sudokus fürs Druckstudio im Hintergrund, damit die Seite nicht stockt.
// Nachricht: {id, kind: 'classic'|'x'|'killer', diff} → {id, puzzle}
import { generate } from './sudoku-core.js';
import { generate as generateKiller } from './killer-core.js';

self.onmessage = e => {
  const { id, kind, diff } = e.data;
  try { self.postMessage({ id, puzzle: kind === 'killer' ? generateKiller(diff) : generate(diff, kind) }); }
  catch (err) { self.postMessage({ id, error: String(err) }); }
};
