# Notes du volet calcul-plan

Fichiers : `src/donnees/unites.js`, `src/calcul/plan/{effectif,repartition,sol,objectif,materiel}.js`,
`src/calcul/ephemerides.js`, test `tests/plan.test.js` (comparaison vm avec
`app1_raw.js` : VU, qU, TU, ui, Jp, JU, JE, fU, Yc, ZU, Vc, Tc, PU, qc, fp, Jc,
dc, fE, Nc, fc, Pc, éphémérides ; tout est égal).

Aucun besoin hors contrat. Points à connaître pour les autres volets :

1. **`recupererColis` écrase le nom du colis** : comme l'original (`{...i, n: H}`),
   le champ `n` du colis renvoyé est le **nombre de porteurs**, pas le nom.
   Le nom reste dans `plan.colis[k].n` : l'interface doit lire le nom dans
   le plan et `n` dans `planCalc.colis[k]` (même indice).
2. **`COLIS_DEFAUT` est gelé** (tableau et objets) : toujours copier
   (`COLIS_DEFAUT.map(c => ({ ...c }))`, comme l'original `vp.map`).
   `NOMS_UNITES` est gelé (contrat) ; `ORDRE_UNITES`, `ROLES_CLES`,
   `COULEURS_UNITES` ne le sont pas (jamais mutés à l'origine).
3. **Paramètres inutilisés gardés** : `ordonnerAvion(paras, unites, portes)`
   n'utilise pas `portes` ; `tiragesRegroupement(..., unites, ...)` n'utilise
   pas `unites` (signatures d'origine).
4. **`repartirAvions`** : le mode « équilibré » est toute valeur autre que
   `"bloc"` (l'original passe `"equilibre"`). `cap` remplace
   `window.__A400?.cap?.() || 116` : l'appelant (`repartirAuto`) passe
   `capaciteMax()`. L'appel `apresAuto()` qui suivait est à faire par
   l'appelant (plan.js / cabines.js), ce module n'en sait rien.
5. **`regroupesAvant` et `tempsPret`** travaillent sur la forme compacte
   `[[{ id, u, perdu, tr }]]` (`o.u` au lieu de `o.p.u`). `regroupesAvant`
   accepte `u` falsy (null, "") pour « toutes unités ».
6. **`lireTableauEffectif` / `tableauEffectif`** (HA et f de eC) sont dans
   `effectif.js` (purs) ; `tableauEffectif` joint par `\n`.
7. `tiragesRegroupement` dépend de `simulerLargage` (`src/calcul/saut.js`) et
   de `creerAleatoire` (`aleatoire.js`) du volet calcul-physique ; le test
   vérifie aussi que `simulerLargage` reproduit `dE` (égal à ce jour).
