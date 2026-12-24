import { CATEGORIES } from './words.js';
import {
  MIN_PLAYERS, checkName, checkPair, clampSettings, createGame, eliminate,
  guessMatches, maxInfiltrators, pickPair, winner,
} from './game.js';

const STORE = 'imposteur.v1';
const ROLE = { civil: 'un civil', impostor: 'un imposteur', white: 'Mr\u00a0White' };
const ROLE_SHORT = { civil: 'Civil', impostor: 'Imposteur', white: 'Mr White' };

const state = {
  screen: 'players',
  players: [],
  nextId: 1,
  settings: { impostors: 1, whites: 0, knows: false },
  hiddenCategories: [],
  pairs: [], // combinaisons ajoutées par les joueurs, gardées sur ce téléphone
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

const ICONS = { remove: 'M6 6l12 12M18 6L6 18', minus: 'M5 12h14', plus: 'M5 12h14M12 5v14' };

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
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
// Règle la taille des grands textes : selon le mot le plus long, ou la longueur totale d'une phrase.
const longest = (text) => Math.max(4, text.length / 4, ...text.split(/[ -]+/).map((w) => w.length));
const inGame = (id) => state.game.players.find((p) => p.id === id);
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const allCategories = () =>
  (state.pairs.length ? [{ id: 'perso', label: 'Vos mots', pairs: state.pairs }, ...CATEGORIES] : CATEGORIES);

/* ---------- Joueurs ---------- */

function playersScreen() {
  const input = h('input', {
    className: 'field', maxLength: 16, placeholder: 'Prénom', 'aria-label': 'Prénom du joueur',
    autocomplete: 'off', autocapitalize: 'words', enterKeyHint: 'done',
  });
  const error = h('p', { className: 'error', role: 'alert' });
  const list = h('ul', { className: 'list' });
  const count = h('span', {});
  const card = h('div', { className: 'card' }, h('div', { className: 'row' }, h('h2', {}, 'Joueurs'), count), list);
  const next = h('button', { className: 'primary push', onclick: () => go({
    screen: 'settings', settings: clampSettings(state.players.length, state.settings),
  }) });

  // Seule la liste est redessinée, pour que le clavier du téléphone reste ouvert.
  const draw = () => {
    list.replaceChildren(...state.players.map((p) => h('li', {},
      h('span', {}, p.name),
      h('button', { className: 'remove', ariaLabel: `Retirer ${p.name}`, onclick: () => {
        state.players = state.players.filter((q) => q !== p);
        error.textContent = '';
        save();
        draw();
      } }, icon('remove')))));
    count.textContent = state.players.length;
    card.hidden = !state.players.length;
    const missing = MIN_PLAYERS - state.players.length;
    next.disabled = missing > 0;
    next.textContent = missing > 0 ? `Encore ${plural(missing, 'joueur')}` : 'Continuer';
  };

  const add = (event) => {
    event.preventDefault();
    const result = checkName(input.value, state.players);
    error.textContent = result.error ?? '';
    input.focus();
    if (result.error) return;
    state.players.push({ id: state.nextId++, name: result.name });
    input.value = '';
    save();
    draw();
  };

  draw();
  return h('section', { className: 'screen' },
    h('div', { className: 'stack' },
      title("L'imposteur"),
      h('p', {}, "Tout le monde reçoit le même mot, sauf l'imposteur. Démasquez-le.")),
    h('form', { className: 'add', onsubmit: add }, input, h('button', {}, 'Ajouter')),
    error,
    card,
    next);
}

/* ---------- Réglages ---------- */

function settingsScreen() {
  const count = state.players.length;
  const max = maxInfiltrators(count);
  const summary = h('p', { role: 'status' });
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
    const minus = h('button', { ariaLabel: `Moins de ${label}`, onclick: () => change(key, -1) }, icon('minus'));
    const value = h('output', {});
    const plus = h('button', { ariaLabel: `Plus de ${label}`, onclick: () => change(key, 1) }, icon('plus'));
    steppers[key] = { minus, value, plus };
    return h('div', { className: 'row' }, h('h2', {}, label), h('div', { className: 'stepper' }, minus, value, plus));
  };

  const knowsHint = h('p', {});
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
    const none = !allCategories().some((c) => !state.hiddenCategories.includes(c.id));
    start.disabled = none;
    start.textContent = none ? 'Choisis au moins une catégorie' : 'Distribuer les mots';
  };

  const knows = h('input', { type: 'checkbox', role: 'switch', checked: state.settings.knows, onchange: () => {
    state.settings.knows = knows.checked;
    save();
    draw();
  } });

  const categories = allCategories().map((c) => {
    const box = h('input', { type: 'checkbox', checked: !state.hiddenCategories.includes(c.id), onchange: () => {
      state.hiddenCategories = state.hiddenCategories.filter((id) => id !== c.id);
      if (!box.checked) state.hiddenCategories.push(c.id);
      save();
      draw();
    } });
    return h('label', { className: 'choice' }, box, h('span', {}, c.label));
  });

  const view = h('section', { className: 'screen' },
    h('div', { className: 'stack' }, title('Réglages'), summary),
    h('div', { className: 'card stack' },
      stepper('impostors', 'Imposteurs'),
      stepper('whites', 'Mr White'),
      h('label', { className: 'row switch' }, h('h2', {}, "L'imposteur connaît son rôle"), knows),
      knowsHint),
    h('div', { className: 'card stack' }, h('h2', {}, 'Catégories de mots'), h('div', { className: 'choices' }, categories),
      h('button', { className: 'secondary', onclick: () => go({ screen: 'words' }) },
        state.pairs.length ? 'Ajouter ou retirer vos mots' : 'Ajouter vos mots')),
    h('div', { className: 'stack push' },
      start,
      h('button', { className: 'link', onclick: () => go({ screen: 'players' }) }, 'Changer les joueurs')));
  draw();
  return view;
}

function startGame() {
  const categories = allCategories();
  const selected = categories.map((c) => c.id).filter((id) => !state.hiddenCategories.includes(id));
  if (!selected.length) return go({ screen: 'settings' });
  const { pair, used } = pickPair(categories, selected, state.used);
  go({
    screen: 'deal', used, game: createGame(state.players, state.settings, pair),
    dealIndex: 0, peekId: null, outId: null, missed: null, won: null,
  });
}

/* ---------- Mots des joueurs ---------- */

function wordsScreen() {
  const field = (label, enterKeyHint) => h('input', {
    className: 'field', maxLength: 40, placeholder: label, 'aria-label': label,
    autocomplete: 'off', autocapitalize: 'sentences', spellcheck: false, enterKeyHint,
  });
  const first = field('Un mot', 'next');
  const second = field('Un mot proche', 'done');
  const error = h('p', { className: 'error', role: 'alert' });
  const added = h('p', { role: 'status' });
  const count = h('span', {});
  const list = h('ul', { className: 'list', hidden: true });
  // La liste reste cachée au départ : celui qui ajoute ses mots ne voit pas ceux des autres.
  const toggle = h('button', { className: 'secondary', onclick: () => { list.hidden = !list.hidden; draw(); } });
  const card = h('div', { className: 'card stack' },
    h('div', { className: 'row' }, h('h2', {}, 'Combinaisons ajoutées'), count), list, toggle);

  const draw = () => {
    list.replaceChildren(...state.pairs.map((p) => h('li', {},
      h('span', {}, p.join(' / ')),
      h('button', { className: 'remove', ariaLabel: `Supprimer ${p.join(' / ')}`, onclick: () =>
        ask('Supprimer cette combinaison ?', p.join(' / '), 'Supprimer', () => {
          state.pairs = state.pairs.filter((q) => q !== p);
          added.textContent = '';
          save();
          draw();
        }) }, icon('remove')))));
    count.textContent = state.pairs.length;
    card.hidden = !state.pairs.length;
    toggle.textContent = list.hidden ? 'Voir les mots' : 'Cacher les mots';
  };

  const add = (event) => {
    event.preventDefault();
    // « Suivant » sur le clavier du téléphone mène au second mot.
    if (document.activeElement === first && first.value.trim() && !second.value.trim()) return second.focus();
    const result = checkPair(first.value, second.value, allCategories().flatMap((c) => c.pairs));
    error.textContent = result.error ?? '';
    added.textContent = result.error ? '' : 'Combinaison ajoutée.';
    if (result.error) return (first.value.trim() ? second : first).focus();
    state.pairs = [...state.pairs, result.pair];
    state.hiddenCategories = state.hiddenCategories.filter((id) => id !== 'perso');
    first.value = '';
    second.value = '';
    save();
    draw();
    first.focus();
  };

  draw();
  return h('section', { className: 'screen' },
    h('div', { className: 'stack' },
      title('Vos mots'),
      h('p', {}, "Écrivez deux mots proches. L'un ira aux civils, l'autre à l'imposteur.")),
    h('form', { className: 'stack', onsubmit: add }, first, second, h('button', { className: 'primary' }, 'Ajouter')),
    error,
    added,
    card,
    h('button', { className: 'secondary push', onclick: () => go({ screen: 'settings' }) }, 'Retour aux réglages'));
}

/* ---------- Distribution ---------- */

function secretFor(player) {
  const white = player.role === 'white';
  const word = white ? ROLE.white : player.word;
  const role = player.role === 'impostor' ? 'Tu es imposteur. Ton mot :' : 'Tu es dans les civils. Ton mot :';
  const letter = white ? 'W' : [...player.word][0];
  return [
    h('span', { className: 'corner', ariaHidden: 'true' }, letter),
    h('span', { className: 'corner', ariaHidden: 'true' }, letter),
    h('p', {}, white ? 'Tu es' : state.game.knows ? role : 'Ton mot :'),
    h('div', { className: 'big', '--len': longest(word) }, word),
    white && h('p', {}, "Tu n'as pas de mot. Écoute les indices et fais semblant."),
  ].filter(Boolean);
}

function secretScreen(player, { footer, doneLabel, onDone }) {
  const secret = h('div', { className: 'face front', ariaLive: 'polite' });
  const done = h('button', { className: 'secondary unseen', onclick: onDone }, doneLabel);
  const lead = h('p', { className: 'lead' });
  const play = h('div', { className: 'play' }, h('div', { className: 'flip' },
    h('div', { className: 'face back' }, h('div', { className: 'pattern' },
      h('div', { className: 'name' }, title(player.name, { className: 'big', '--len': longest(player.name) })))),
    secret));

  const label = (opened) => {
    lead.textContent = opened ? `Ta carte, ${player.name}` : 'Passe le téléphone à';
    hold.textContent = opened ? 'Relâcher pour cacher' : 'Maintenir pour voir ta carte';
  };
  // Le mot n'existe dans la page que pendant l'appui.
  let clearing;
  const open = () => {
    clearTimeout(clearing);
    secret.replaceChildren(...secretFor(player));
    play.classList.add('open');
    done.classList.remove('unseen');
    label(true);
  };
  const close = () => {
    if (!play.classList.contains('open')) return;
    play.classList.remove('open');
    label(false);
    clearing = setTimeout(() => secret.replaceChildren(), 220);
  };
  const isPress = (e) => e.key === ' ' || e.key === 'Enter';
  const hold = h('button', {
    className: 'primary hold',
    onpointerdown: (e) => { open(); hold.setPointerCapture(e.pointerId); },
    onpointerup: close, onpointercancel: close, onlostpointercapture: close, onblur: close,
    onkeydown: (e) => { if (isPress(e)) { e.preventDefault(); if (!e.repeat) open(); } },
    onkeyup: (e) => { if (isPress(e)) close(); },
    oncontextmenu: (e) => e.preventDefault(),
  });
  hideSecret = close;
  label(false);

  return h('section', { className: 'screen deal' }, lead, play, footer && h('p', {}, footer),
    h('div', { className: 'stack' }, hold, done));
}

let hideSecret = () => {};
document.addEventListener('visibilitychange', () => { if (document.hidden) hideSecret(); });

function dealScreen() {
  const { players } = state.game;
  const last = state.dealIndex === players.length - 1;
  return secretScreen(players[state.dealIndex], {
    footer: `Joueur ${state.dealIndex + 1} sur ${players.length}`,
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
    h('li', {}, h('button', { onclick: () => onPick(p) }, p.name))));
}

const roleList = (players) => h('ul', { className: 'list' },
  players.map((p) => h('li', {}, h('span', {}, p.name), h('span', {}, ROLE_SHORT[p.role]))));

function roundScreen() {
  const { players, starterId } = state.game;
  const alive = players.filter((p) => p.alive);
  const gone = players.filter((p) => !p.alive);
  return h('section', { className: 'screen' },
    h('div', { className: 'stack' },
      title(`${inGame(starterId).name} commence`),
      h('p', {}, 'Donnez chacun un indice sur votre mot. Votez, puis touchez le joueur éliminé.')),
    voteList(alive, (p) => ask(`Éliminer ${p.name} ?`, 'Son rôle sera montré à tout le monde.', `Éliminer ${p.name}`,
      () => go({ screen: 'out', outId: p.id, missed: null, game: eliminate(state.game, p.id) }))),
    gone.length > 0 && h('div', { className: 'card' }, h('div', { className: 'row' }, h('h2', {}, 'Éliminés')), roleList(gone)),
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

  const parts = [h('div', { className: `card role stack${guessing ? '' : ' push'}` },
    h('p', { className: 'lead' }, `${player.name}, c'était`),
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
    if (state.missed) parts.push(h('p', { className: 'lead' }, `« ${state.missed} », ce n'était pas le mot des civils.`));
    parts.push(h('button', { className: 'primary push', onclick: next }, winner(state.game) ? 'Voir le résultat' : 'Tour suivant'));
  }
  return h('section', { className: 'screen' }, parts);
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
    h('dl', { className: 'card words' },
      h('div', {}, h('dt', {}, 'Mot des civils'), h('dd', {}, pair.civil)),
      has('impostor') && h('div', {}, h('dt', {}, "Mot de l'imposteur"), h('dd', {}, pair.impostor))),
    h('div', { className: 'card' }, h('div', { className: 'row' }, h('h2', {}, 'Les rôles')), roleList(players)),
    h('div', { className: 'stack push' },
      h('button', { className: 'primary', onclick: startGame }, 'Rejouer'),
      h('button', { className: 'secondary', onclick: () => go({ screen: 'settings', game: null }) }, 'Changer les réglages')));
}

const SCREENS = {
  players: playersScreen, settings: settingsScreen, words: wordsScreen, deal: dealScreen, peek: peekScreen,
  round: roundScreen, forgot: forgotScreen, out: outScreen, end: endScreen,
};

if (!SCREENS[state.screen] || (!state.game && !['players', 'settings', 'words'].includes(state.screen))) state.screen = 'players';
if (state.players.length < MIN_PLAYERS && !state.game) state.screen = 'players';
go();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
