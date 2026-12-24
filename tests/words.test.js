import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../words.js';
import { guessMatches } from '../game.js';

const pairs = CATEGORIES.flatMap((c) => c.pairs);

test('environ 200 paires, toutes complètes', () => {
  assert.ok(pairs.length >= 200, `${pairs.length} paires`);
  for (const p of pairs) {
    assert.equal(p.length, 2);
    assert.ok(p.every((w) => typeof w === 'string' && w.trim() === w && w), JSON.stringify(p));
  }
});

test('aucun mot ne sert deux fois', () => {
  const words = pairs.flat().map((w) => w.toLowerCase());
  assert.deepEqual(words.filter((w, i) => words.indexOf(w) !== i), []);
});

test("le mot de l'imposteur ne compte jamais comme bonne réponse", () => {
  for (const [a, b] of pairs) {
    assert.ok(!guessMatches(a, b, a), `${a} / ${b}`);
    assert.ok(guessMatches(a, a, b), a);
  }
});
