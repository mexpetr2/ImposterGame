import { CATEGORIES } from './words.js';
import {
  MIN_PLAYERS, checkName, clampSettings, createGame, eliminate,
  guessMatches, maxInfiltrators, pickPair, winner,
} from './game.js';

const STORE = 'imposteur.v1';
const COLORS = ['#ff8fb1', '#ffc94a', '#7cc8ff', '#ff9a5c', '#c3a6ff', '#8ce0b0', '#f2ef7d', '#6fe0e0'];
const ROLE = { civil: 'un civil', impostor: 'un imposteur', white: 'Mr White' };
const ROLE_SHORT = { civil: 'Civil', impostor: 'Imposteur', white: 'Mr White' };

const state = {
  screen: 'players',
  players: [],
  nextId: 1,
  settings: { impostors: 1, whites: 0, knows: false },
  hiddenCategories: [],
  used: [],
  game: null,
  dealIndex: 0, // joueur qui reçoit le téléphone
  peekId: null, // joueur qui relit son mot en cours de partie
  outId: null, // dernier éliminé
  missed: null, // proposition ratée de Mr White
  won: null,
};

try {
  Object.assign(state, JSON.parse(localStorage.getItem(STORE)) ?? {});
} catch { /* stockage indisponible ou illisible : on repart de zéro */ }

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch { /* le jeu marche aussi sans sauvegarde */ }
}

// Crée un élément. Les textes passent par des nœuds texte, jamais par du HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key.startsWith('--')) el.style.setProperty(key, value);
    else if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const app = document.getElementById('app');

function go(changes = {}) {
  Object.assign(state, changes);
  save();
  app.replaceChildren(SCREENS[state.screen]());
  window.scrollTo(0, 0);
  app.querySelector('h1')?.focus({ preventScroll: true });
}

const title = (text, props = {}) => h('h1', { tabIndex: -1, ...props }, text);
const longest = (text) => Math.max(4, ...text.split(/[\s-]+/).map((w) => w.length));
const color = (player) => COLORS[player.color % COLORS.length];
const inGame = (id) => state.game.players.find((p) => p.id === id);
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/* ---------- Joueurs ---------- */

function playersScreen() {
  const input = h('input', {
    className: 'field', maxLength: 16, placeholder: 'Prénom', 'aria-label': 'Prénom du joueur',
    autocomplete: 'off', autocapitalize: 'words', enterKeyHint: 'done',
  });
  const error = h('p', { className: 'error', role: 'alert' });
  const list = h('ul', { className: 'tags' });
  const next = h('button', { className: 'primary push', onclick: () => go({
    screen: 'settings', settings: clampSettings(state.players.length, state.settings),
  }) });

  // Seule la liste est redessinée, pour que le clavier du téléphone reste ouvert.
  const draw = () => {
    list.replaceChildren(...state.players.map((p) => h('li', { className: 'tag', '--c': color(p) },
      h('span', {}, p.name),
      h('button', { ariaLabel: `Retirer ${p.name}`, onclick: () => {
        state.players = state.players.filter((q) => q !== p);
        error.textContent = '';
        save();
        draw();
      } }, '×'))));
    const missing = MIN_PLAYERS - state.players.length;
    next.disabled = missing > 0;
    next.textContent = missing > 0 ? `Encore ${plural(missing, 'joueur')}` : `Continuer à ${state.players.length}`;
  };

  const add = (event) => {
    event.preventDefault();
    const result = checkName(input.value, state.players);
    error.textContent = result.error ?? '';
    input.focus();
    if (result.error) return;
    // Première couleur libre, pour que deux voisins se distinguent même après un retrait.
    const taken = state.players.map((p) => p.color);
    const free = COLORS.findIndex((_, i) => !taken.includes(i));
    const chosen = free >= 0 ? free : state.players.length % COLORS.length;
    state.players.push({ id: state.nextId++, name: result.name, color: chosen });
    input.value = '';
    save();
    draw();
  };

  draw();
  return h('section', { className: 'screen' },
    h('header', { className: 'cover' }, title("L'imposteur"), h('div', { className: 'eyes', ariaHidden: 'true' }, h('i'), h('i'))),
    h('div', { className: 'stack' },
      h('h2', {}, 'Qui joue ?'),
      h('form', { className: 'add', onsubmit: add }, input, h('button', {}, 'Ajouter')),
      error),
    list,
    next);
}

/* ---------- Réglages ---------- */

function settingsScreen() {
  const count = state.players.length;
  const max = maxInfiltrators(count);
  const summary = h('p', { className: 'soft', role: 'status' });
  const steppers = {};

  // Quand le maximum est atteint, ajouter un rôle retire un joueur de l'autre rôle.
  const change = (key, delta) => {
    const other = key === 'impostors' ? 'whites' : 'impostors';
    const s = { ...state.settings };
    s[key] += delta;
    s[other] = Math.min(s[other], max - s[key]);
    state.settings = clampSettings(count, s);
    save();
    draw();
  };

  const stepper = (key, label) => {
    const minus = h('button', { ariaLabel: `Moins de ${label}`, onclick: () => change(key, -1) }, '−');
    const value = h('output', {});
    const plus = h('button', { ariaLabel: `Plus de ${label}`, onclick: () => change(key, 1) }, '+');
    steppers[key] = { minus, value, plus };
    return h('div', { className: 'row' }, h('h2', {}, label), h('div', { className: 'stepper' }, minus, value, plus));
  };

  const knowsHint = h('p', { className: 'soft' });
  const start = h('button', { className: 'primary', onclick: startGame });

  const draw = () => {
    const { impostors, whites, knows } = state.settings;
    for (const [key, s] of Object.entries(steppers)) {
      s.value.textContent = state.settings[key];
      s.minus.disabled = state.settings[key] === 0 || impostors + whites === 1;
      s.plus.disabled = state.settings[key] >= max;
    }
    const civils = count - impostors - whites;
    summary.textContent = [
      plural(civils, 'civil'), impostors && plural(impostors, 'imposteur'), whites && `${whites} Mr White`,
    ].filter(Boolean).join(', ');
    knowsHint.textContent = knows
      ? 'Chacun voit son rôle avec son mot.'
      : "L'imposteur voit son mot sans savoir qu'il est différent.";
    const none = !CATEGORIES.some((c) => !state.hiddenCategories.includes(c.id));
    start.disabled = none;
    start.textContent = none ? 'Choisis au moins une catégorie' : 'Distribuer les mots';
  };

  const knows = h('input', { type: 'checkbox', role: 'switch', checked: state.settings.knows, onchange: () => {
    state.settings.knows = knows.checked;
    save();
    draw();
  } });

  const categories = CATEGORIES.map((c) => {
    const box = h('input', { type: 'checkbox', checked: !state.hiddenCategories.includes(c.id), onchange: () => {
      state.hiddenCategories = state.hiddenCategories.filter((id) => id !== c.id);
      if (!box.checked) state.hiddenCategories.push(c.id);
      save();
      draw();
    } });
    return h('label', { className: 'choice' }, box, h('span', {}, c.label));
  });

  const view = h('section', { className: 'screen' },
    title(`${count} joueurs`),
    h('div', { className: 'stack' }, stepper('impostors', 'Imposteurs'), stepper('whites', 'Mr White'), summary),
    h('div', { className: 'stack' },
      h('label', { className: 'row switch' }, h('h2', {}, "L'imposteur connaît son rôle"), knows),
      knowsHint),
    h('div', { className: 'stack' }, h('h2', {}, 'Mots'), h('div', { className: 'tags' }, categories)),
    h('div', { className: 'stack push' },
      start,
      h('button', { className: 'link', onclick: () => go({ screen: 'players' }) }, 'Changer les joueurs')));
  draw();
  return view;
}

function startGame() {
  const selected = CATEGORIES.map((c) => c.id).filter((id) => !state.hiddenCategories.includes(id));
  if (!selected.length) return go({ screen: 'settings' });
  const { pair, used } = pickPair(CATEGORIES, selected, state.used);
  go({
    screen: 'deal', used, game: createGame(state.players, state.settings, pair),
    dealIndex: 0, peekId: null, outId: null, missed: null, won: null,
  });
}

/* ---------- Distribution ---------- */

function secretFor(player) {
  if (player.role === 'white') {
    return [h('p', {}, 'Tu es'), h('div', { className: 'big', '--len': 5 }, 'Mr White'),
      h('p', {}, "Tu n'as pas de mot. Écoute les indices et fais semblant.")];
  }
  const role = player.role === 'impostor' ? 'Tu es imposteur. Ton mot :' : 'Tu es dans les civils. Ton mot :';
  return [h('p', {}, state.game.knows ? role : 'Ton mot :'),
    h('div', { className: 'big', '--len': longest(player.word) }, player.word)];
}

function secretScreen(player, { footer, doneLabel, onDone }) {
  const secret = h('div', { className: 'secret', ariaLive: 'polite' });
  const done = h('button', { className: 'secondary', disabled: true, onclick: onDone }, doneLabel);
  const stage = h('div', { className: 'stage' }, secret,
    h('div', { className: 'shutter' },
      h('p', {}, 'Passe le téléphone à'),
      title(player.name, { className: 'big', '--len': longest(player.name) }),
      footer && h('p', { className: 'count' }, footer)));
  const view = h('section', { className: 'deal', '--c': color(player) }, stage);

  // Le mot n'existe dans la page que pendant l'appui.
  let clearing;
  const open = () => {
    clearTimeout(clearing);
    secret.replaceChildren(...secretFor(player));
    stage.classList.add('open');
    done.disabled = false;
  };
  const close = () => {
    if (!stage.classList.contains('open')) return;
    stage.classList.remove('open');
    clearing = setTimeout(() => secret.replaceChildren(), 200);
  };
  const isPress = (e) => e.key === ' ' || e.key === 'Enter';
  const hold = h('button', {
    className: 'primary hold',
    onpointerdown: (e) => { open(); hold.setPointerCapture(e.pointerId); },
    onpointerup: close, onpointercancel: close, onlostpointercapture: close, onblur: close,
    onkeydown: (e) => { if (isPress(e)) { e.preventDefault(); if (!e.repeat) open(); } },
    onkeyup: (e) => { if (isPress(e)) close(); },
    oncontextmenu: (e) => e.preventDefault(),
  }, 'Maintiens pour voir ton mot');
  hideSecret = close;

  view.append(h('div', { className: 'deal-actions' }, hold, done));
  return view;
}

let hideSecret = () => {};
document.addEventListener('visibilitychange', () => { if (document.hidden) hideSecret(); });

function dealScreen() {
  const { players } = state.game;
  const last = state.dealIndex === players.length - 1;
  return secretScreen(players[state.dealIndex], {
    footer: `${state.dealIndex + 1} sur ${players.length}`,
    doneLabel: last ? 'Commencer la partie' : "J'ai vu, joueur suivant",
    onDone: () => go(last ? { screen: 'round' } : { dealIndex: state.dealIndex + 1 }),
  });
}

const peekScreen = () => secretScreen(inGame(state.peekId), {
  doneLabel: "J'ai vu, retour à la partie",
  onDone: () => go({ screen: 'round', peekId: null }),
});

/* ---------- Tour de jeu ---------- */

function ask(question, detail, confirmLabel, onConfirm) {
  const box = h('dialog', { onclose: () => box.remove() },
    h('div', { className: 'stack' },
      h('h2', {}, question),
      detail && h('p', {}, detail),
      h('button', { className: 'primary', onclick: () => { box.close(); onConfirm(); } }, confirmLabel),
      h('button', { className: 'secondary', onclick: () => box.close() }, 'Annuler')));
  document.body.append(box);
  box.showModal();
}

const quit = () => ask('Arrêter la partie ?', 'Les rôles de cette partie seront perdus.', 'Arrêter la partie',
  () => go({ screen: 'settings', game: null }));

function voteList(players, onPick) {
  return h('ul', { className: 'votes' }, players.map((p) =>
    h('li', {}, h('button', { '--c': color(p), onclick: () => onPick(p) }, p.name))));
}

function roundScreen() {
  const { players, starterId } = state.game;
  const alive = players.filter((p) => p.alive);
  const gone = players.filter((p) => !p.alive);
  return h('section', { className: 'screen' },
    h('div', { className: 'stack' },
      title(`${inGame(starterId).name} commence`),
      h('p', { className: 'soft' }, "Chacun donne un indice sur son mot, à tour de rôle. Débattez, votez, puis touchez le joueur éliminé.")),
    voteList(alive, (p) => ask(`Éliminer ${p.name} ?`, 'Son rôle sera montré à tout le monde.', `Éliminer ${p.name}`,
      () => go({ screen: 'out', outId: p.id, missed: null, game: eliminate(state.game, p.id) }))),
    gone.length > 0 && h('ul', { className: 'gone' }, gone.map((p) => h('li', {}, h('s', {}, p.name), `, ${ROLE[p.role]}`))),
    h('div', { className: 'stack push' },
      h('button', { className: 'secondary', onclick: () => go({ screen: 'forgot' }) }, "Quelqu'un a oublié son mot"),
      h('button', { className: 'link', onclick: quit }, 'Arrêter la partie')));
}

function forgotScreen() {
  return h('section', { className: 'screen' },
    title('Qui a oublié son mot ?'),
    voteList(state.game.players.filter((p) => p.alive), (p) => go({ screen: 'peek', peekId: p.id })),
    h('button', { className: 'secondary push', onclick: () => go({ screen: 'round' }) }, 'Retour à la partie'));
}

/* ---------- Révélation ---------- */

function outScreen() {
  const player = inGame(state.outId);
  const { pair } = state.game;
  const guessing = player.role === 'white' && state.missed === null;
  const next = () => {
    const won = winner(state.game);
    go(won ? { screen: 'end', won } : { screen: 'round' });
  };

  const parts = [h('div', { className: 'stack' },
    h('p', {}, `${player.name}, c'était`),
    title(ROLE[player.role], { className: 'big', '--len': longest(ROLE[player.role]) }))];

  if (guessing) {
    const input = h('input', { className: 'field', placeholder: 'Le mot des civils', 'aria-label': 'Le mot des civils',
      autocomplete: 'off', autocorrect: 'off', spellcheck: false, enterKeyHint: 'done' });
    const error = h('p', { className: 'error', role: 'alert' });
    parts.push(h('form', { className: 'stack push', onsubmit: (e) => {
      e.preventDefault();
      const guess = input.value.trim();
      if (!guess) { error.textContent = 'Écris un mot.'; input.focus(); return; }
      if (guessMatches(guess, pair.civil, pair.impostor)) go({ screen: 'end', won: 'white' });
      else go({ missed: guess });
    } },
    h('h2', {}, 'Trouve le mot des civils et tu gagnes.'), input, error,
    h('button', { className: 'primary' }, 'Proposer ce mot'),
    h('button', { type: 'button', className: 'secondary', onclick: () => go({ missed: '' }) }, 'Je ne sais pas')));
  } else {
    if (state.missed) parts.push(h('p', {}, `« ${state.missed} », ce n'était pas le mot des civils.`));
    parts.push(h('button', { className: 'primary push', onclick: next }, winner(state.game) ? 'Voir le résultat' : 'Tour suivant'));
  }
  return h('section', { className: 'screen reveal', '--c': color(player) }, parts);
}

/* ---------- Fin ---------- */

function endScreen() {
  const { players, pair } = state.game;
  const has = (role) => players.some((p) => p.role === role);
  const infiltres = !has('white') ? (players.filter((p) => p.role === 'impostor').length > 1 ? 'Les imposteurs gagnent' : "L'imposteur gagne")
    : !has('impostor') ? 'Mr White gagne' : 'Les infiltrés gagnent';
  const text = { civils: 'Les civils gagnent', white: 'Mr White gagne', infiltres }[state.won];
  return h('section', { className: 'screen' },
    title(text),
    h('dl', { className: 'words' },
      h('div', {}, h('dt', {}, 'Mot des civils'), h('dd', {}, pair.civil)),
      has('impostor') && h('div', {}, h('dt', {}, "Mot de l'imposteur"), h('dd', {}, pair.impostor))),
    h('ul', { className: 'roles' }, players.map((p) => h('li', {}, h('span', {}, p.name), h('span', {}, ROLE_SHORT[p.role])))),
    h('div', { className: 'stack push' },
      h('button', { className: 'primary', onclick: startGame }, 'Rejouer'),
      h('button', { className: 'secondary', onclick: () => go({ screen: 'settings', game: null }) }, 'Changer les réglages')));
}

const SCREENS = {
  players: playersScreen, settings: settingsScreen, deal: dealScreen, peek: peekScreen,
  round: roundScreen, forgot: forgotScreen, out: outScreen, end: endScreen,
};

if (!SCREENS[state.screen] || (!state.game && !['players', 'settings'].includes(state.screen))) state.screen = 'players';
if (state.players.length < MIN_PLAYERS && !state.game) state.screen = 'players';
go();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
