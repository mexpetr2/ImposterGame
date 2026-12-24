import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maxInfiltrators, clampSettings, checkName, checkPair, pickPair, createGame,
  eliminate, winner, guessMatches,
} from '../game.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `J${i + 1}` }));
const pair = { civil: 'Plage', impostor: 'Piscine' };
const base = { impostors: 1, whites: 0, knows: false };
const count = (g, role) => g.players.filter((p) => p.role === role).length;
const idsOf = (g, role) => g.players.filter((p) => p.role === role).map((p) => p.id);

test('les civils restent toujours majoritaires', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 20].map(maxInfiltrators), [1, 1, 2, 2, 3, 9]);
});

test('clampSettings réduit les infiltrés quand des joueurs partent', () => {
  const s = clampSettings(4, { impostors: 2, whites: 2, knows: true });
  assert.equal(s.impostors + s.whites, 1);
  assert.equal(s.knows, true);
});

test('clampSettings garde au moins un infiltré et permet Mr White seul', () => {
  assert.deepEqual(clampSettings(5, { impostors: 0, whites: 0 }), { impostors: 1, whites: 0 });
  assert.deepEqual(clampSettings(5, { impostors: 0, whites: 1 }), { impostors: 0, whites: 1 });
});

test('checkName refuse les noms vides et les doublons', () => {
  const list = [{ name: 'Léa' }];
  assert.equal(checkName('  Max ', list).name, 'Max');
  assert.ok(checkName('   ', list).error);
  assert.ok(checkName('LÉA', list).error);
  assert.ok(checkName('Zoé', players(20)).error);
});

test('checkPair nettoie les deux mots', () => {
  assert.deepEqual(checkPair('  tarte   aux pommes ', 'écharpe', []).pair, ['Tarte aux pommes', 'Écharpe']);
});

test('checkPair refuse les mots vides, illisibles ou identiques', () => {
  assert.ok(checkPair('Plage', '  ', []).error);
  assert.ok(checkPair('', 'Plage', []).error);
  assert.ok(checkPair('Plage', '???', []).error);
  assert.ok(checkPair('Le chat', 'CHATS', []).error);
});

test('checkPair refuse une combinaison déjà là, dans un sens ou dans l\'autre', () => {
  const list = [['Plage', 'Piscine']];
  assert.ok(checkPair('plage', 'piscine', list).error);
  assert.ok(checkPair('Piscine', 'La plage', list).error);
  assert.ok(checkPair('Plage', 'Lac', list).pair);
});

test('createGame distribue les bons rôles et les bons mots', () => {
  for (let i = 0; i < 200; i++) {
    const g = createGame(players(8), { impostors: 2, whites: 1, knows: false }, pair);
    assert.equal(count(g, 'impostor'), 2);
    assert.equal(count(g, 'white'), 1);
    assert.equal(count(g, 'civil'), 5);
    for (const p of g.players) {
      assert.equal(p.word, { civil: 'Plage', impostor: 'Piscine', white: null }[p.role]);
    }
    assert.notEqual(g.players.find((p) => p.id === g.starterId).role, 'white');
  }
});

test("chaque joueur peut tomber sur l'imposteur", () => {
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(idsOf(createGame(players(4), base, pair), 'impostor')[0]);
  assert.equal(seen.size, 4);
});

test('les civils gagnent quand tous les infiltrés sont sortis', () => {
  let g = createGame(players(7), { impostors: 1, whites: 1 }, pair);
  assert.equal(winner(g), null);
  g = eliminate(g, idsOf(g, 'impostor')[0]);
  assert.equal(winner(g), null);
  g = eliminate(g, idsOf(g, 'white')[0]);
  assert.equal(winner(g), 'civils');
});

test("les infiltrés gagnent quand il ne reste qu'un civil", () => {
  let g = createGame(players(4), base, pair);
  const [a, b] = idsOf(g, 'civil');
  g = eliminate(g, a);
  assert.equal(winner(g), null);
  g = eliminate(g, b);
  assert.equal(winner(g), 'infiltres');
});

test('le joueur qui commence reste en vie et jamais Mr White', () => {
  for (let i = 0; i < 100; i++) {
    let g = createGame(players(7), { impostors: 1, whites: 2 }, pair);
    g = eliminate(g, g.starterId);
    const s = g.players.find((p) => p.id === g.starterId);
    assert.ok(s.alive);
    assert.notEqual(s.role, 'white');
  }
});

test('guessMatches ignore accents, majuscules, articles et pluriels', () => {
  assert.ok(guessMatches('  la PLAGE ', 'Plage'));
  assert.ok(guessMatches('ecole', 'École'));
  assert.ok(guessMatches("l'hôpital", 'Hôpital'));
  assert.ok(guessMatches('l’hôpital', 'Hôpital'));
  assert.ok(guessMatches('gateaux', 'Gâteau'));
  assert.ok(guessMatches('porte monnaie', 'Porte-monnaie'));
  assert.ok(guessMatches('oeuf', 'Œuf'));
});

test('guessMatches pardonne une faute de frappe sur un mot long seulement', () => {
  assert.ok(guessMatches('trotinette', 'Trottinette'));
  assert.ok(!guessMatches('rat', 'Chat'));
  assert.ok(!guessMatches('poule', 'Boule'));
});

test("guessMatches refuse le vide, un autre mot et le mot de l'imposteur", () => {
  assert.ok(!guessMatches('', 'Plage'));
  assert.ok(!guessMatches('la', 'Plage'));
  assert.ok(!guessMatches('Piscine', 'Plage', 'Piscine'));
  assert.ok(!guessMatches('boisson', 'Poisson', 'Boisson'));
});

const cats = [
  { id: 'a', pairs: [['a1', 'a2'], ['a3', 'a4']] },
  { id: 'b', pairs: [['b1', 'b2']] },
];

test('pickPair ne répète rien avant épuisement, puis repart', () => {
  let used = [];
  const seen = [];
  for (let i = 0; i < 3; i++) {
    const r = pickPair(cats, ['a', 'b'], used);
    used = r.used;
    seen.push([r.pair.civil, r.pair.impostor].sort().join());
  }
  assert.equal(new Set(seen).size, 3);
  const again = pickPair(cats, ['a', 'b'], used);
  assert.ok(again.pair.civil);
  assert.equal(again.used.length, 1);
});

test('pickPair respecte les catégories et garde l’historique des autres', () => {
  const first = pickPair(cats, ['b'], []);
  const second = pickPair(cats, ['b'], [...first.used, 'a1|a2']);
  assert.ok(['b1', 'b2'].includes(second.pair.civil));
  assert.ok(second.used.includes('a1|a2'));
});

test('pickPair tire au hasard le mot des civils', () => {
  const seen = new Set();
  for (let i = 0; i < 100; i++) seen.add(pickPair(cats, ['b'], []).pair.civil);
  assert.deepEqual([...seen].sort(), ['b1', 'b2']);
});
