# Jeu de l'imposteur : design

Statut : validé le 2026-12-23, avec l'ajout de l'interrupteur « L'imposteur connaît son rôle ».

## Intention

Jouer à l'imposteur entre amis avec un seul téléphone qui tourne, avec une base de mots classique et, plus tard, les private jokes du groupe.

## Décidé par Clément

- Un seul téléphone pour toute la partie.
- On entre le nom de tous les joueurs au début.
- Le nombre d'imposteurs et de Mr White est réglable.
- L'imposteur reçoit un mot proche de celui des civils.
- Un interrupteur avant la partie dit si l'imposteur connaît son rôle ou non.
- Une base de mots basique est fournie. Les private jokes sont ajoutées par les joueurs dans l'application.

## Approches

1. **Page web installable, sans framework (retenue, choix de Claude).** Marche sur iPhone et Android, s'ouvre sans réseau une fois ajoutée à l'écran d'accueil, rien à compiler. Il faut la mettre en ligne une fois.
2. **Application native (Expo).** Plus intégrée au téléphone, mais installation pénible sur iPhone sans compte développeur, sans gain pour ce jeu.
3. **Simple fichier HTML envoyé au téléphone.** Aucun hébergement, mais s'ouvre mal sur iPhone et ne s'installe pas.

## Règles (propositions de Claude)

- De 3 à 20 joueurs. Au moins un infiltré (imposteur ou Mr White), et toujours plus de civils que d'infiltrés.
- Interrupteur désactivé (par défaut) : l'imposteur voit son mot comme un civil, sans savoir qu'il est imposteur. Activé : il voit son mot et « Tu es l'imposteur ». Les civils voient alors aussi leur rôle.
- Mr White voit qu'il est Mr White et n'a pas de mot.
- Dans chaque paire, le mot des civils est tiré au hasard entre les deux.
- Le joueur qui commence est tiré au hasard, jamais Mr White.
- Indices, débat et vote se font à l'oral. On touche ensuite le nom de l'éliminé, et son rôle s'affiche.
- Mr White éliminé tape sa proposition. Le jeu compare sans tenir compte des accents, majuscules, articles et pluriels simples, et pardonne une faute de frappe sur les mots de 7 lettres ou plus. S'il trouve, il gagne. Sinon la partie continue sans montrer le mot.
- Les civils gagnent quand tous les infiltrés sont éliminés. Les infiltrés gagnent quand il ne reste qu'un civil.

## Écrans

1. **Joueurs** : ajout et retrait des noms, gardés d'une partie à l'autre.
2. **Réglages** : nombre d'imposteurs et de Mr White, interrupteur « L'imposteur connaît son rôle », catégories de mots.
3. **Distribution** : « Passe le téléphone à X », puis maintenir appuyé pour voir le mot. Relâcher le cache.
4. **Tour de jeu** : qui commence, joueurs encore en vie, bouton d'élimination, bouton pour revoir son mot.
5. **Révélation** du rôle, avec la proposition de Mr White si besoin.
6. **Fin** : gagnants, les deux mots, tous les rôles, puis rejouer avec les mêmes joueurs.

## Mots

- Environ 200 paires en français, rangées par catégories.
- Une paire déjà jouée ne revient pas avant que les catégories choisies soient épuisées.
- Les joueurs ajoutent leurs propres combinaisons dans l'application (décision du 24/12/2026). Elles forment la catégorie « Vos mots », jouable seule ou mélangée, masquée tant qu'elle est vide.
- La liste des combinaisons ajoutées est cachée par défaut, pour ne pas dévoiler les mots des autres.

## Hors périmètre

Scores cumulés, chronomètre, jeu à plusieurs téléphones.

## Contraintes

- Aucune donnée envoyée : les noms et les combinaisons ajoutées restent sur le téléphone.
- Mise en ligne seulement avec l'accord de Clément.

## Laissé au constructeur

Style visuel, découpage du code, tests de la logique (rôles, victoire, comparaison des mots).
