// Erzeugt Zahlenstraßen im Hintergrund, damit die Seite nicht stockt.
// Nachricht: {id, n, diff} → {id, puzzle}
import { generate } from './strassen-core.js';

self.onmessage = e => {
  const { id, n, diff } = e.data;
  try { self.postMessage({ id, puzzle: generate(n, diff) }); }
  catch (err) { self.postMessage({ id, error: String(err) }); }
};
