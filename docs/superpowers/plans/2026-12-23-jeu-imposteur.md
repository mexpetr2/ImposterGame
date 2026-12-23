# Jeu de l'imposteur : plan

**But :** jeu de l'imposteur sur un seul téléphone, en page web installable.
**Spec :** `docs/superpowers/specs/2026-12-23-jeu-imposteur-design.md`
**Technique :** HTML, CSS et modules JS sans dépendance ni compilation. Tests avec `node --test`.

## Fichiers

- `game.js` : règles pures, sans DOM ni stockage. Le hasard est injecté (`rng`).
- `words.js` : catégories et paires. `private-jokes.js` : paires du groupe.
- `app.js` : écrans et sauvegarde locale. `style.css`, `index.html`.
- `sw.js`, `manifest.webmanifest`, `icons/` : installation et hors ligne.

## Tâches

- [x] Règles : `maxInfiltrators`, `clampSettings`, `checkName`, `pickPair`, `createGame`, `eliminate`, `winner`, `guessMatches`
- [x] Mots : environ 200 paires, sans doublon
- [x] Écrans : joueurs, réglages, distribution, tour, révélation, fin
- [x] Installation et hors ligne
- [x] Parties complètes jouées au format téléphone

## Points à surveiller

- Page rechargée en pleine partie : elle reprend au même endroit, mot caché.
- Retrait de joueurs après réglage : le nombre d'infiltrés redescend.
- Interrupteur désactivé : rien ne distingue l'écran de l'imposteur de celui d'un civil.
- Mr White se trompe : le mot n'apparaît pas tant que la partie continue.
- Prénoms en double, vides ou très longs.
