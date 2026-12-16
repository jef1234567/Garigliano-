# Notes du volet calcul-physique

## Dépendances vers d'autres volets
- `src/calcul/moteur.js` importe, selon le contrat : `terrain/echantillon.js`
  (`interfaceTerrain`), `terrain/cadre.js` (`cleZone`), `calcul/plan/repartition.js`
  (`affecterParas`), `calcul/plan/sol.js` (`pointsRegroupement`, `rejoindre`,
  `tiragesRegroupement`, `tempsPret`), `calcul/plan/objectif.js`
  (`carteItineraires`), `calcul/plan/materiel.js` (`recupererColis`).
  Si l'un d'eux manque, `tests/calcul.test.js` saute les tests de `calculer()`
  (motif affiché). Avec les fichiers des autres volets présents, 10 tests sur 10
  donnent des nombres identiques au bit près à l'original (4 jeux de réglages sans
  plan ; 2 jeux avec plan : PR, arrivées, colis, tirages compacts, et 6 premiers
  tirages d'un calcul à 24 = calcul à 6).

## Lancement des tests
- `node --test tests/` échoue sous Node 22 (« Cannot find module …/tests ») :
  le script `test` de `package.json` devrait être `node --test tests/*.test.js`
  (ou `node --test`). Fichier hors de mon volet : à corriger par qui en a la charge.
  En attendant : `node --test tests/calcul.test.js`.

## Choix faits dans client.js
- Un seul calcul en vol. Quand une nouvelle demande arrive alors qu'un calcul
  n'est pas revenu, le Worker est arrêté (`terminate`) et recréé à la demande :
  le calcul périmé est abandonné au lieu d'être attendu. Contrepartie : le cache
  d'itinéraires du moteur (vivant dans le Worker) est perdu ; le recalcul de la
  carte coûte environ 0,15 à 0,4 s (mesure Node, terrain école).
- Ordres de grandeur (Node, plan par défaut, 120 paras) : calcul complet à 24
  tirages ≈ 0,7 s ; à 6 tirages (cache d'itinéraires chaud) ≈ 0,3 s.
- Si le Worker lève à la création ou signale une erreur de chargement
  (`onerror`), repli définitif sur `calculer()` direct dans un `setTimeout(…, 0)`.
- Erreur du moteur dans le Worker : `{id, erreur: String(e)}` → promesse rejetée
  avec `new Error(erreur)` (sans `perime`).

## Petites libertés sans effet sur les nombres
- `calculEquipage` (Yp) : l'original créait `Ge(graine ^ 21930)` sans jamais le
  consommer ; non repris (aucun effet). Les paramètres `graine` et `sol` restent
  dans la signature pour suivre le contrat.
- `moteur.calculer` : si `plan.obj` est absent (ne devrait pas arriver, l'interface
  le résout par `objectifCourant()`), l'objectif est recréé comme `h()` d'origine
  (fin de zone + 700 m, gauche - 900 m) sans muter le plan.
