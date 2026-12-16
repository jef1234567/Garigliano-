# Notes du volet interface

Fichiers : `src/ui/outils.js`, `reglages.js`, `bilan.js`, `chronologie.js`, `app.js`,
`src/main.js`, `src/plan/onglets/effectifs.js`, `aeronefs.js`, `meteo.js`,
`reglagesIntegres.js`, `src/plan/cabines.js`, `src/donnees/modeles.js`,
`src/donnees/aeronefs.js`. `src/etat.js` est resté tel quel (rien à compléter).
`src/ui/styles.css` : voir point 2.

## Vérification faite

- `node --check` sur chaque fichier ; `vite build` sans avertissement ;
  `node --test tests/*.test.js` : 26 tests sur 26.
- `modelesOrigine()`, `AERONEFS`, `CADENCES`, `cabineA400MOrigine()` comparés à
  `DEFMOD`, `AVT`, `CAD`, `CFG0` d'ext.js (Node) : identiques.
- Banc Playwright (Chrome sans écran, WebGL logiciel) hors dépôt : la page
  d'origine `Simulateur_largage_v9.html` et `dist/index.html` côte à côte, mêmes
  actions, puis comparaison de `#g`, `#d`, `#mk`, `#cam`, `#park`, `#pc` de chaque
  onglet et du localStorage (plan, réglages, bibliothèque). Résultats
  **identiques** pour :
  - le démarrage (école ; Wright enregistrée, avec chargement de zone « garde ») ;
  - tous les onglets hors Effectifs / Aéronefs ; pour ces deux-là, le contenu
    est celui d'origine redistribué (Effectifs = sections sans la partie avions ;
    Aéronefs = partie avions + ancien onglet Cabines, à l'identique) ;
  - un enchaînement : détail et ajout de para, désengagement d'unité, retrait de
    para, ajout de section, renommage, cabine A400M mixte puis complète, ordre
    alterné, nombre de sièges d'un câble, cadence, nombre d'avions, siège
    désactivé, échange de places, C-130J-30, avion 2 en C-160, avion 1 non
    équipé, chargement automatique, situation type c139, bibliothèque (dupliquer,
    renommer, ajouter un poste, supprimer), zone Ger-Azet, une porte ;
  - météo (prévision enregistrée réappliquée, puis correction manuelle d'un
    curseur), heure tenue de jour → bascule jour/nuit, sélection dans l'ordre de
    saut puis « vivre le saut » (phase Jouer), Préparer / Jouer ;
  - plan de chargement CSV (octet pour octet), regroupement imposé (`data-pr`)
    et point de regroupement libre (`#place`) par touche du terrain 3D, cycle
    de la vue 3D temporaire ; déplacement de la zone Ger-Azet (`#zpl`) ;
  - affichage mobile (800 px, tactile) : `#cabmap`, panneaux ;
  - sans WebGL : aucune erreur, plan et bilan fonctionnent.
  Seuls écarts : identifiants `Date.now()` des modèles dupliqués (attendu).

## Choix et écarts au contrat

1. **Exports ajoutés** (contrat muet) : `brancherInterface()` dans `ui/app.js`
   (écouteurs du §8 étape 5 : `#tabs`, `#bprep`/`#bjeu`, `terrainTouche`,
   indicateur, `resize`, clics en capture) ; `apresConfig()` dans
   `plan/cabines.js` (= `cfgChange` d'ext.js, utilisé par l'onglet Aéronefs).
2. **`styles.css`** : la dernière ligne (`body{…max-width:190mm…}@page{…}`) était
   la feuille de la fiche de saut, chaîne interne au bundle extraite par erreur ;
   elle cassait la mise en page de l'application. Retirée (la fiche garde sa
   propre feuille dans `exports.js`). Ajout en fin de fichier de la règle de
   l'indicateur `#calc`.
3. **Onglets Effectifs, Aéronefs, Météo** : `rendu()` renvoie directement
   `<div id="effx|aerx|mto">contenu</div>` (l'original rendait un conteneur vide
   puis le remplissait dans `X.tab`) ; `rafraichirEffectifs/Aeronefs/Meteo()`
   redessinent le conteneur. Le parking est dessiné par `apresRenduOnglet`.
4. **`texteLumiere()`** renvoie `null` tant que `etat.planCalc` est nul (#jn vide
   pendant le tout premier calcul), conformément au contrat §7.10.
5. **Placement** : un seul `etat.placement` remplace `cb`, `pz`, `placing`. À
   l'origine, « Déplacer la zone » après un placement demandé par le plan non
   terminé laissait `cb` prioritaire ; ici la dernière demande l'emporte.
6. **HUD** : au démarrage, `#h1`/`#h2` restent vides jusqu'à « Jouer le plan »
   (l'animation est figée dès le départ ; l'original passait une image avant que
   son module ext.js ne fige l'animation). Invisible : le HUD est masqué en
   phase Préparer.
7. **Enregistrement des réglages** : `sauverReglages()` a lieu à l'application
   du résultat (contrat §3.5), donc environ 0,5 à 1 s après une modification ;
   l'original enregistrait de façon synchrone. Une fermeture immédiate de la page
   peut perdre le dernier réglage (le plan, lui, est enregistré tout de suite).
8. Gardes ajoutées sans effet visible : `afficherBilan`, `dessinerPosers`,
   `dessinerMontee`, `majHud`, `afficherMarqueurs`, « Copier le bilan » ne font
   rien si `etat.res` est nul ; `#traj` ne redessine pas sans résultat ;
   `basculerSiege` crée `plan.cabOff` s'il manque ; placement « zone » ignoré
   sans repère de zone.
9. `appliquerPrevision` enregistre la météo par `ecrireJSON` (erreur ignorée) ;
   l'original pouvait lever si localStorage refusait.

## Points incertains

- Comportement d'origine conservé tel quel, peut-être involontaire : une touche
  de siège dans `#park` alors que l'onglet Aéronefs n'est pas affiché
  sélectionne bien la place, mais le dessin n'est pas redessiné (pas de
  surlignage) tant que l'onglet n'est pas ouvert (`renderCab` sortait faute de
  `#cabx`).
- Non testés en navigateur (réseau ou fichier requis) : chargement IGN
  (`#zign`), ouverture et enregistrement d'un fichier de zone (`#zfi`, `#zsv`),
  récupération Open-Meteo (`#mtget`).
  Relus contre l'original.
- `package.json` : le script `test` (`node --test tests/`) échoue sous Node 22
  (déjà signalé par calcul-physique) ; `node --test tests/*.test.js` passe.
