# Notes du volet plan-interface

Fichiers : `src/plan/plan.js`, `persistance.js`, `exports.js`,
`src/plan/onglets/{ordre,repartition,sol,objectif,materiel,horaire,echanges}.js`.

## Vérification faite

Banc d'essai hors dépôt (bouchons pour `ui/outils.js`, `ui/app.js`, `cabines.js`,
`reglagesIntegres.js`, `effectifs.js`, `aeronefs.js`, `meteo.js`) : `eC` d'origine
(`app1_raw.js` dans `vm`, avec `kc` et le crochet) et la version propre (moteur
`calculer()` réel), sur un DOM factice. Résultat : HTML de `#pc` **identique** pour
ordre, avions, sol, obj, mat, heure, exp, et appels de dessin des canevas `#pg` et `#pn`
identiques, sur 5 jeux (base, avion manquant, mode bloc, seuil/regroupement imposé/colis
ajouté, une porte) ; fiche de saut HTML et plan JSON identiques ; enchaînement de clics
(nAv, mode, ◀, échange de places, oeil, avion manquant, côté, regroupement imposé,
pr0, objectif, ajout/modification/suppression de colis, heure tenue, compagnie
exemple) : plan et HTML identiques à chaque étape. Le GeoJSON n'a pas été comparé
(il faut une zone réelle).

## Choix et écarts au contrat

1. **`ONGLETS`** : entrées `[id, titre, module]` où `module` est une **fonction**
   qui renvoie l'objet onglet (`ONGLETS[k][2]()`). Raison : `ONGLETS` est une
   constante et les modules d'onglets importent `plan.js` (import circulaire) ; une
   référence directe lèverait une erreur TDZ si un module d'onglet est chargé avant
   `plan.js`. `const [id, titre] = ONGLETS[k]` fonctionne comme prévu.
2. **`heureTenue()` et `texteLumiereH(h, la, lo)`** sont exportés par
   `onglets/horaire.js` (comme dans `noms.json`) ; `plan.js` importe `heureTenue`
   pour `heureH()`.
3. **Message `#xm` de l'onglet Échanger** (« n paras chargés. », « Ligne
   illisible… », « Ce fichier n'est pas… ») : l'original redessinait l'onglet de
   façon synchrone **avant** d'écrire le message ; avec le calcul asynchrone, le
   rendu du résultat l'effaçait. Le message est donc conservé pour les rendus de
   l'onglet Échanger tant que le calcul en cours au moment du message n'est pas
   terminé (`etat.calculEnCours`), puis oublié (comme l'original au rendu suivant).
4. **Onglet Matériel** : un colis qui n'a pas encore de résultat
   (`planCalc.colis[k]` absent, calcul en retard après « Ajouter un colis »)
   affiche « Calcul en cours… » au lieu de « Équipe de undefined… ».
5. `dessiner()` ne fait rien si l'onglet a `besoinCalcul` et que `planCalc` est nul.
6. Les gardes `?.` ajoutées (résultats en retard) ne changent pas l'affichage quand
   les résultats sont à jour (vérifié ci-dessus).

## Attentes envers les autres volets

- **`src/ui/outils.js`** : `preparerCanvas(canvas, hauteur)` doit reproduire `N`
  de eC (ratio `min(2, devicePixelRatio || 1)`, largeur `clientWidth || 300`,
  `ctx.scale`, police `11.5px "Segoe UI",system-ui,sans-serif`) ; `telecharger`
  doit renvoyer une promesse **rejetée** en cas d'échec (exports.js écrit alors le
  message dans `#xm`).
- **`src/ui/app.js`** : `recalculer()`, `vivreSaut(i)`,
  `demanderPlacement({ mode: "rappel", rappel(x, c) }, message)` ; le rappel reçoit
  `x`, `c` déjà arrondis (sol.js et objectif.js les enregistrent tels quels).
  `basculerPlan()` restaure `reglagesHorsPlan` : `activerPlan()` ne le fait pas
  (comme `At.set`).
- **`src/plan/cabines.js`** : `capaciteMax()`, `capaciteType()` (repli `|| 116`
  côté plan.js comme l'original), `placerDansSieges()`, `exporterPlanChargement()`.
- **`onglets/effectifs.js`** : le bouton `data-un` (section engagée / non engagée,
  `ap` d'origine) n'est plus traité par plan.js : il doit l'être par
  `onglet.clic` d'effectifs.js (`basculerUnite`). De même, tout ce que le gestionnaire
  `click`/`change`/`keydown` d'ext.js traitait (data-det, del, rm, add, nsa, ren,
  bibliothèque, cabines, météo…) relève des `onglet.clic/changement/touche` des
  onglets du volet interface : plan.js n'appelle que l'onglet **actif**.
- **`reglagesIntegres.js`** : `ongletZone` et `ongletLargage` rendent
  `<p class="h" id="jn"></p>` ; `apresRenduOnglet(id)` est appelé à la fin de
  chaque `rendre()`.
- `plan.js` ignore les événements dont la cible est dans `#g` (§6 du contrat).
- `sauverPlanCourant()` émet `planModifie` après chaque enregistrement.
