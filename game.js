// Règles du jeu, sans affichage ni stockage. Rôles : 'civil', 'impostor', 'white'.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Les civils doivent rester strictement plus nombreux que les infiltrés.
export const maxInfiltrators = (playerCount) => Math.max(1, Math.floor((playerCount - 1) / 2));

export function clampSettings(playerCount, settings) {
  const max = maxInfiltrators(playerCount);
  let impostors = Math.min(Math.max(0, settings.impostors), max);
  const whites = Math.min(Math.max(0, settings.whites), max - impostors);
  if (impostors + whites === 0) impostors = 1;
  return { ...settings, impostors, whites };
}

const stripAccents = (text) =>
  text.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function checkName(raw, players) {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) return { error: 'Écris un prénom.' };
  if (players.length >= MAX_PLAYERS) return { error: `${MAX_PLAYERS} joueurs maximum.` };
  if (players.some((p) => stripAccents(p.name) === stripAccents(name))) {
    return { error: `${name} est déjà dans la liste.` };
  }
  return { name };
}

const pairKey = ([a, b]) => `${a}|${b}`;

// Tire une paire jamais jouée. Une fois tout joué, les catégories choisies repartent de zéro.
export function pickPair(categories, selectedIds, used, rng = Math.random) {
  const pool = categories.filter((c) => selectedIds.includes(c.id)).flatMap((c) => c.pairs);
  let history = used;
  let fresh = pool.filter((p) => !history.includes(pairKey(p)));
  if (!fresh.length) {
    const poolKeys = new Set(pool.map(pairKey));
    history = history.filter((k) => !poolKeys.has(k));
    fresh = pool;
  }
  const chosen = pick(fresh, rng);
  const [civil, impostor] = rng() < 0.5 ? chosen : [chosen[1], chosen[0]];
  return { pair: { civil, impostor }, used: [...history, pairKey(chosen)] };
}

export function createGame(players, settings, pair, rng = Math.random) {
  const { impostors, whites } = clampSettings(players.length, settings);
  const roles = shuffle(
    players.map((_, i) => (i < impostors ? 'impostor' : i < impostors + whites ? 'white' : 'civil')),
    rng,
  );
  const dealt = players.map((p, i) => ({
    ...p,
    role: roles[i],
    word: roles[i] === 'white' ? null : pair[roles[i]],
    alive: true,
  }));
  return {
    pair,
    knows: Boolean(settings.knows),
    players: dealt,
    starterId: pick(dealt.filter((p) => p.role !== 'white'), rng).id,
  };
}

export function eliminate(game, id) {
  const players = game.players.map((p) => (p.id === id ? { ...p, alive: false } : p));
  let { starterId } = game;
  if (starterId === id) {
    const from = players.findIndex((p) => p.id === id);
    const order = [...players.slice(from), ...players.slice(0, from)];
    starterId = (order.find((p) => p.alive && p.role !== 'white') ?? order.find((p) => p.alive))?.id;
  }
  return { ...game, players, starterId };
}

// 'civils', 'infiltres', ou null si la partie continue.
export function winner(game) {
  const alive = game.players.filter((p) => p.alive);
  const civils = alive.filter((p) => p.role === 'civil').length;
  if (civils === alive.length) return 'civils';
  return civils <= 1 ? 'infiltres' : null;
}

const ARTICLES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd']);

function normalize(text) {
  const words = stripAccents(text).split(/[^a-z0-9]+/).filter(Boolean);
  while (words.length && ARTICLES.has(words[0])) words.shift();
  return words.map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)).join('');
}

// Vérifie une combinaison écrite par les joueurs. `pairs` : toutes celles qui existent déjà.
export function checkPair(rawA, rawB, pairs) {
  const pair = [rawA, rawB].map((raw) => {
    const word = raw.trim().replace(/\s+/g, ' ');
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
  if (!pair[0] || !pair[1]) return { error: 'Écris les deux mots.' };
  const [a, b] = pair.map(normalize);
  if (!a || !b) return { error: 'Chaque mot doit contenir des lettres ou des chiffres.' };
  if (a === b) return { error: 'Les deux mots doivent être différents.' };
  const exists = pairs.some((p) => {
    const [c, d] = p.map(normalize);
    return (a === c && b === d) || (a === d && b === c);
  });
  return exists ? { error: 'Cette combinaison existe déjà.' } : { pair };
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// Une faute de frappe est pardonnée à partir de 7 lettres, sauf si elle donne le mot de l'imposteur.
export function guessMatches(guess, word, impostorWord = '') {
  const g = normalize(guess);
  const w = normalize(word);
  if (!g) return false;
  if (g === w) return true;
  if (impostorWord && g === normalize(impostorWord)) return false;
  return w.length >= 7 && distance(g, w) <= 1;
}
