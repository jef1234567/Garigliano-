# Notes du volet scene-moteur

Fichiers : `src/scene/scene.js`, `animation.js`, `cameras.js`, `rose.js`.

## Vérification

- `node --check` sur les quatre fichiers.
- Banc de test hors dépôt (Node, chargeur qui remplace `ui/chronologie.js` et
  `ui/outils.js`, `performance.now` figé) : le `Qc` d'origine (extrait
  d'`app2.js`, avec `Ec`, `Ba`, `wU`, `wp`, `nc`, `yp`, `Mp`, `Oe`, `AM`) et
  `animer()` tournent côte à côte sur des résultats réels du moteur
  (`calculer()`), avec quatre jeux de réglages (1 à 3 avions, 40 à 116 paras,
  gaine, couche de vent, vent nul) et des changements de caméra (auto, yeux,
  sol, para, zone, porte, avion, para suivant, regard décalé). Aucun écart sur :
  matrices et nombres des instances (sol, marche, voiles, gaines), pastilles de
  poser, position et orientation de la caméra, plan proche, cible des
  commandes, fumigène, drapeau, soleil et caméra d'ombre, avions et hélices,
  feu vert, mode et transition de caméra. Le banc détecte bien un écart de
  0,01 s sur le temps.
- `creerScene()` n'a pas pu être exécutée hors navigateur (WebGL) : relue
  ligne à ligne contre `vy` (couleurs converties en hexadécimal et vérifiées).

## Points à connaître pour les autres volets

1. **Ordre au démarrage** : `creerScene()` lit `etat.mobile` (rapport de
   pixels, taille des ombres, terrain et voile allégés) ; `etat.mobile` doit
   donc être posé avant (c'est le cas dans l'ordre du contrat §8).
2. **`scene.reconstruire()`** lit `etat.reglages`, `etat.zone` et
   `etat.terrain` (interface du fil principal, avec `z.im` pour la photo) : à
   appeler après `etat.terrain = interfaceTerrain(...)`, comme dans
   `recalculer()`.
3. **`scene.majDonnees(couleurPara)`** et `animer()` ne font rien sans
   `etat.res`. `animer()` lit `etat.ventAnim` (posé avec `etat.res` dans
   `appliquer`, contrat §3.5).
4. **Touche du terrain** : `scene.js` émet `terrainTouche { x, c }` seulement
   si le rayon coupe le plan `y = ter(0, 0)` (sinon rien, et
   `etat.placement` reste posé, comme à l'origine).
5. **`afficherPlan`** tolère `arrivees[u]` absent (itinéraire omis), `colis`
   nul et `objectif` nul (mât « Objectif » omis) pour les résultats en retard
   d'un calcul (contrat §0).
6. **Boucle** : `demarrerBoucle()` ne lance la boucle qu'une fois. Les hélices
   des maquettes C-130/C-160 tournent même quand `etat.figee` est vrai (la
   boucle `tourne` d'ext.js était indépendante de `hold`) ; dt commun à la
   boucle, borné à 0,1 s.
7. **`tempsLent`** est émis toutes les 400 ms quand l'animation n'est pas
   figée. L'original ne redessinait `#gr` que si `#gr.clientWidth` est non nul :
   ce test revient à l'écouteur (`ui/bilan.js`).
8. **Dépendances vers le volet interface** : `animation.js` importe
   `majHud` et `definirLecture` de `src/ui/chronologie.js` et `$` de
   `src/ui/outils.js` (lecture de `#vit`). `majHud()` doit reprendre la fin de
   `Qc` (#h1, #h2, position de #tl) ; elle est appelée à chaque image si
   `etat.res`, même sans scène (comme l'original).
9. **Imports circulaires** `animation.js` ↔ `cameras.js` : aucun appel
   importé au chargement (vecteurs de travail créés avec `THREE` directement).
10. Supprimés car inutilisés ou remplacés : `kM` (Float32Array), le matériau
    blanc `Q` et le matériau `K` de `vy`, la variable `m = k * 0` de `data()`,
    `QB.cb / pz / placing` (remplacés par `etat.placement`), `window.__S.set`
    (aide de capture d'écran).
11. `#sui` (« Para suivant ») ne fait rien tant que `etat.res` est nul
    (l'original aurait levé une exception).
