# Pilote de Canadair (version 3D)

Jeu mobile (PWA) pour enfants de **10 ans et plus** : piloter un Canadair, écoper, larguer l'eau sur les feux.
Reconstruit en 3D (three.js) à partir de la première version 2D (Phaser), dont le dépôt d'origine a été perdu.
La boucle de jeu, les règles et les réglages de la version 2D sont conservés (voir `src/systems`).

# Règles de travail

- En cas de conflit entre une demande et les choix ci-dessous, **demander** avant d'agir.
- Étapes courtes : jeu qui démarre, tests verts, commit, liste de ce qu'il faut tester sur téléphone.
- Toutes les valeurs de réglage du jeu sont dans `src/config/tuning.ts`. Aucun nombre magique ailleurs.
- Aucune dépendance réseau à l'exécution. Aucune publicité, aucun traceur, aucune collecte de données, aucun achat.
- TypeScript strict, commentaires en français, noms de variables en anglais.
- Ne jamais inventer une API : vérifier dans les types de la version installée (`node_modules/three`, `@types/three`).
- La logique de jeu (`src/systems`) ne dépend pas de l'affichage : elle reste testable avec Vitest.

# Choix validés par l'utilisateur

- Public : 10 ans et plus, un seul mode (règles de l'ancien « Grand pilote »). Pas de mode facile.
- Affichage 3D (three.js), caméra de profil ; les dessins d'enfant sont abandonnés.
- Modèle 3D : Canadair CL-215 (fourni par un ami, licence inconnue) → **non publié** dans ce dépôt public ;
  `scripts/convert-canadair.py` le convertit (Blender) ; sans lui, avion de remplacement.
- Écopage en 6 s ; retour vers le lac plus rapide ; largage en écoulement (1,2 s) ; l'eau éteint les flammes touchées.
- Second Canadair (ailier) qui largue la même eau au même endroit, 1,4 s plus tard.
- Pompiers actifs (arrosent aussi les gros feux) ; feu vif (`spreadBase` 0,2).
- Victoire quand toutes les flammes sont éteintes, même si le feu s'éteint seul.
- Plein écran, paysage, format borné entre 16:9 et 2,5:1.
- 3 paysages : forêt, collines, côte.

# Commandes

`npm run dev`, `npm run build`, `npm run build:single`, `npm run typecheck`, `npm test`, `npm run e2e`
(dans le cloud : `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run e2e`).
