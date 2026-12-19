// Erzeugt Kakuro, Futoshiki und Rechenquadrate im Hintergrund.
// Nachricht: {id, kind, size, diff} → {id, puzzle}
import { generate as kakuro } from './kakuro-core.js';
import { generate as futoshiki } from './futoshiki-core.js';
import { generate as rechenquadrat } from './rechenquadrat-core.js';

const GEN = { kakuro, futoshiki, rechenquadrat };
self.onmessage = e => {
  const { id, kind, size, diff } = e.data;
  try { self.postMessage({ id, puzzle: GEN[kind](size, diff) }); }
  catch (err) { self.postMessage({ id, error: String(err) }); }
};
