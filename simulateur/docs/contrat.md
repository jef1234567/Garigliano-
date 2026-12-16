# Contrat de reconstruction du simulateur de largage

Ce document fixe l'architecture, les noms exportés et les règles que suivent les
7 volets. Il complète `docs/noms.json` (correspondance nom minifié → module et
nouveau nom) et `src/etat.js` (état partagé et bus d'événements, déjà écrit).

Sources de référence (lecture seule) : `/tmp/claude-0/s/533588691670/re/`
`app1.js`, `app2.js`, `ext.js`, `three_map.json`, `data_names.json`.

## 0. Règles communes

- JavaScript moderne, modules ES, noms français en camelCase, JSDoc courte en
  français sur chaque export, commentaires brefs en français.
- **Fidélité** : mêmes formules, constantes, ordre des tirages aléatoires,
  textes affichés (accents, espaces insécables, ponctuation compris). Ne rien
  ajouter ni retirer, sauf ce que ce contrat demande (calcul en Worker,
  nouvelle organisation des onglets, indicateur « Calcul en cours »).
- `src/calcul/**` et `src/terrain/echantillon.js` (+ `src/terrain/cadre.js`
  qu'il importe) : **ni DOM, ni Three.js, ni `etat.js`, ni import `?raw`**. Ils
  tournent dans le Web Worker.
- Three.js uniquement dans `src/scene/` (`import * as THREE from 'three'`,
  addons `three/addons/controls/OrbitControls.js`,
  `three/addons/utils/BufferGeometryUtils.js`). Table des classes :
  `three_map.json` (`uA.X` ou `X` → classe Three).
- Données texte : `import x from '../donnees/fichier.txt?raw'`. Les maquettes
  C-130/C-160 (6 Mo et 5 Mo) : `import texte from '../donnees/maquette_c130.json?raw'`
  et `JSON.parse` à la première demande (comme l'original, qui lisait
  `<script id="m3d-…">` à la demande).
- Plus de `window.__A400`, `window.__S`, ni variables globales : `src/etat.js`
  (objet `etat`, `emettre`, `ecouter`) et imports.
- Chaque volet n'écrit que ses fichiers. Un besoin absent du contrat va dans
  `docs/notes/<volet>.md` (ex. `docs/notes/scene-moteur.md`), sans modifier les
  fichiers d'un autre volet. Seul le volet **interface** peut ajouter des règles
  **à la fin** de `src/ui/styles.css` (indicateur de calcul) et modifier
  `index.html` (normalement inutile).
- **Imports circulaires** : tolérés entre modules du fil principal (ES modules)
  **à condition qu'aucun module n'appelle une fonction importée au niveau
  supérieur** (au chargement). Tout appel se fait dans des fonctions appelées
  après le démarrage (main.js). Les constantes partagées (tableaux, objets) ne
  doivent pas dépendre d'un import circulaire à l'évaluation.
- **Objets remplacés en bloc** : `etat.reglages`, `etat.plan`, `etat.res`,
  `etat.planCalc` peuvent être remplacés par un nouvel objet à tout moment
  (situation de départ, ouverture d'un plan, nouveau résultat). Ne jamais en
  garder une référence durable : relire `etat.xxx` à chaque usage.
- Les fonctions de rendu (onglets, bilan, scène) doivent tolérer
  `etat.res === null` et `etat.planCalc === null` (avant le premier résultat), et
  des résultats **en retard d'un calcul** sur `etat.plan` (une unité ajoutée
  n'a pas encore d'entrée dans `planCalc.arrivees`, un colis ajouté pas encore
  d'entrée dans `planCalc.colis`…) : chaînage optionnel `?.`, valeurs par défaut,
  jamais d'exception.

## 1. Volets et fichiers

| Volet | Fichiers |
|---|---|
| calcul-physique | `src/calcul/aleatoire.js`, `air.js`, `vent.js`, `saut.js`, `securite.js`, `bilan.js`, `moteur.js`, `calcul.worker.js`, `client.js` |
| calcul-plan | `src/calcul/plan/effectif.js`, `repartition.js`, `sol.js`, `objectif.js`, `materiel.js`, `src/calcul/ephemerides.js`, `src/donnees/unites.js` |
| terrain | `src/terrain/zones.js`, `cadre.js`, `echantillon.js`, `chargement.js` |
| plan-interface | `src/plan/plan.js`, `persistance.js`, `exports.js`, `src/plan/onglets/ordre.js`, `repartition.js`, `sol.js`, `objectif.js`, `materiel.js`, `horaire.js`, `echanges.js` |
| scene-objets | `src/scene/a400m.js`, `paras.js`, `terrain3d.js`, `ciel.js`, `outils.js`, `autresAvions.js` |
| scene-moteur | `src/scene/scene.js`, `animation.js`, `cameras.js`, `rose.js` |
| interface | `src/etat.js` (compléter sans casser), `src/ui/outils.js`, `reglages.js`, `bilan.js`, `chronologie.js`, `app.js`, `src/main.js`, `src/plan/onglets/effectifs.js`, `aeronefs.js`, `meteo.js`, `reglagesIntegres.js`, `src/plan/cabines.js`, `src/donnees/modeles.js`, `src/donnees/aeronefs.js` |

## 2. Architecture et dépendances

```
main.js ── démarre tout (ordre §8)
ui/app.js ── orchestrateur : recalculer(), zones, phases, nuit, placements, panneaux
   ├─ calcul/client.js ──(Worker)── calcul/calcul.worker.js ── calcul/moteur.js
   │                                     moteur → saut, bilan, vent, air, aleatoire, securite,
   │                                              calcul/plan/{repartition, sol, objectif, materiel},
   │                                              terrain/echantillon (+cadre)
   ├─ ui/{reglages, bilan, chronologie, outils}
   ├─ plan/plan.js ── onglets/*, cabines.js, exports.js, persistance.js
   └─ scene/scene.js ── scene/{a400m, paras, terrain3d, ciel, outils, autresAvions}
        scene/animation.js (boucle) ── cameras.js, rose.js, ui/chronologie.majHud
```

Qui appelle qui (principaux flux) :

- Un réglage change (`#g`) → `changerReglage()` (ui/reglages) → recalcul différé
  de 90 ms → `recalculer()` (ui/app).
- Le plan change → `recalculerPlan()` (plan/plan) → `sauverPlan` + `rendre()`
  immédiat + `recalculer()`.
- `recalculer()` → `preparerCalcul()` (plan) → `demanderCalcul()` (client) →
  application du résultat : scène, frise, bilan, réglages,
  `appliquerResultatsPlan()` (plan) → `rendre()` (plan) →
  `apresRenduOnglet()` (onglets/reglagesIntegres).
- Touche du terrain : scene.js émet `terrainTouche` → ui/app applique
  `etat.placement`.
- Boucle d'animation (scene/animation) → `animer(dt)` → `majHud()`
  (ui/chronologie), `dessinerRose()` ; toutes les 400 ms émet `tempsLent` →
  `dessinerMontee()` (ui/bilan).

## 3. Protocole de calcul (fixé)

### 3.1 `src/calcul/moteur.js`

```js
/** Calcul pur et synchrone. */
export function calculer(entree) // -> sortie
export function appliquerAvant(params, plan) // -> nouvel objet params (avions, paras tirés du plan)
```

`entree = { params, graine, zone, plan, tirages }`

- `params` : copie de `etat.reglages` (clés de `REGLAGES_BASE` + `alt`, `nuit`).
  `alt` est déjà posé par l'interface (= `terrain.ref`).
- `graine` : `etat.graine` (7).
- `zone` : `null` (terrain école) ou `zonePourCalcul(etat.zone)` :
  `{ nom, la, lo, mla, mlo, hla, hlo, hx, hy, z, lats, lons, bits }` (bits :
  `Uint8Array` 250 000 ou absent).
- `plan` : `null` (planification inactive) ou copie structurée de `etat.plan`
  dont `obj` est **déjà résolu** par `objectifCourant()` et `main` déjà remis à
  zéro si besoin (`preparerCalcul()`).
- `tirages` : 24 (complet) ou 6 (résultat rapide).

Ordre exact (fonction `Xt` et `eC` d'origine) :

1. `P = plan ? appliquerAvant(params, plan) : { ...params }` :
   `P.avions = plan.av.length`, `P.paras = Math.max(2, ...plan.av.map(a => a.length))`.
2. `T = interfaceTerrain(P, zone)` ; `sol = T.z ? T.ter : null`.
3. `unites = plan.ordre.filter(u => plan.L.some(p => p.u == u))` (= `U()`).
4. Crochet (si plan) — `j` d'origine :
   `J = affecterParas(J, plan)` ; `PR = pointsRegroupement(J, plan, P, unites)` ;
   pour chaque saut `rejoindre(s, PR[s.p.u], P)` ; renvoie `J` (PR mémorisé).
5. `res = calculerBilan(P, graine, sol, T.bois, plan ? crochet : null)`.
6. Sans plan : `return { res, planCalc: null }`.
7. `tir = res.N ? tiragesRegroupement(P, plan, PR, unites, sol, T.bois, graine, tirages) : []`
   puis forme compacte : pour chaque tirage, `[{ id: s.p.id, u: s.p.u, perdu: s.perdu, tr: s.tr }]`.
8. Itinéraires : clé `[obj.x, obj.c, cleZone(P, zone), P.axe, P.zL, P.zW, P.marche, P.nuit, P.cE, P.cN].join()` ;
   si la clé change : `carteItineraires(obj, T.ter, T.bois, dansCarte, P.marche, P.nuit)`
   avec `dansCarte = (x, c) => { if (!T.F) return true; const [E, N] = T.F.en(x, c); return Math.abs(E) < 2450 && Math.abs(N) < 2450; }`.
   Cache conservé dans le module (mémo pur, déterministe).
9. `arrivees = {}` ; pour `u` de `unites` si `PR[u]` :
   `r = route(PR[u].x, PR[u].c)` ;
   `pret = tempsPret(tirCompacts, u, plan.seuil / 100, nbParas(u))` avec
   `nbParas(u) = plan.L.filter(p => p.u == u).length` ;
   `arrivees[u] = { ...(r || { t: Infinity, d: 0, mont: 0, L: [] }), pret, arr: pret + (r ? r.t : Infinity) }`.
10. `colis = recupererColis(res.J, plan, P, res.V, PR)`.
11. `return { res, planCalc: { PR, arrivees, colis, tirages: tirCompacts } }`.

`sortie.res` = objet d'origine `cA` (voir §3.4). `res.J[i].p` est une **copie**
du para (structured clone) : comparer par `id`, jamais par référence.
`Infinity` traverse `postMessage` sans souci (pas de JSON).

Propriété utile : les 6 premiers tirages d'un calcul à 24 sont identiques à
ceux d'un calcul à 6 (même graine, `creerAleatoire(graine + 99)` consommé dans
l'ordre).

### 3.2 `src/calcul/calcul.worker.js`

`onmessage = ({ data: { id, entree } }) => postMessage({ id, sortie: calculer(entree) })`.
En cas d'exception : `postMessage({ id, erreur: String(e) })`.

### 3.3 `src/calcul/client.js`

```js
import CalculWorker from './calcul.worker.js?worker&inline';
/**
 * @param entree  voir §3.1 (tirages ignoré : fixé par le client)
 * @param options { progressif = false, surPartiel = null }
 * @returns Promise<sortie>
 */
export function demanderCalcul(entree, { progressif = false, surPartiel = null } = {})
```

- Le **dernier appel l'emporte** : la promesse d'un appel devenu périmé est
  **rejetée** avec une `Error` portant `perime = true` ; son `surPartiel` n'est
  jamais appelé. Le client peut `terminate()` puis recréer le Worker pour
  abandonner un calcul en cours.
- `progressif && entree.plan` : premier calcul avec `tirages: 6` → `surPartiel(sortie)`,
  puis calcul avec `tirages: 24` → résout la promesse. Sans plan : un seul
  calcul (`tirages: 24`).
- Si `Worker` est indisponible (création qui lève) : repli sur `calculer()`
  appelé directement (dans un `setTimeout(…, 0)` pour rester asynchrone), mêmes
  règles de péremption.
- Erreur du moteur : promesse rejetée (sans `perime`).

### 3.4 Contenu de `res` (objet `cA`)

Issu de `calculerBilan` : `{ ...simulerLargage (J, V, np, Ls, nom, xV, cAx), R,
N, nOk, nArb, need, needW, maxN, pass, tl, tr, pres, dmin, tOut, tLand, t50,
t80, t100, vz, vImp, hO, der, lim }`.
Chaque saut `J[i]` : `{ k, i, d, te, x, c, z, tl, to, vz, vs, hO, rec
(Float32Array, x/y/z tous les 0,2 s), u1, u2, u3, ok, arb, R, prep, dist, tm,
tr, p? }` (`p` si plan).

### 3.5 `recalculer()` — `src/ui/app.js` (remplace `Xt`)

```js
/** @param {{reinit?: boolean}} [options] reinit = argument e de Xt (true, false ou absent) */
export function recalculer(options = {}) // -> Promise<void>
```

Tout ce qui précède le premier `await` est **synchrone** (l'entrée est
construite avant de rendre la main, cf. démarrage §8 qui remplace
`etat.reglages` juste après l'appel) :

1. `fraction = etat.tSol === undefined || etat.t < etat.tSol ? null : friseDepuisTemps(etat.t)`.
2. `avecPlan = etat.planActif` ; si vrai : `etat.reglagesHorsPlan ??= [reglages.avions, reglages.paras]`
   puis `preparerCalcul()` (plan.js).
3. `etat.terrain = interfaceTerrain(etat.reglages, etat.zone)` ;
   `etat.reglages.alt = etat.terrain.ref`.
4. `entree = { params: { ...etat.reglages }, graine: etat.graine, zone: zonePourCalcul(etat.zone), plan: avecPlan ? structuredClone(etat.plan) : null, tirages: 24 }`.
5. `etat.calculEnCours = true ; emettre('calcul', { enCours: true })`.
6. `demanderCalcul(entree, { progressif: avecPlan, surPartiel: s => appliquer(s, true) })`
   puis `appliquer(s, false)`. Rejet `perime` : ignoré silencieusement. Autre
   erreur : `console.error` + `afficherMessage("Erreur de calcul")`. Dans tous
   les cas, si cet appel est le dernier : `calculEnCours = false`,
   `emettre('calcul', { enCours: false })`.

`appliquer(sortie, partiel)` (suite de `Xt`, dans cet ordre) :

1. `etat.res = sortie.res ; etat.planCalc = sortie.planCalc ; etat.ventAnim = profilVent(etat.reglages)`.
2. `etat.tSol = res.tLand + 6 ; etat.tFin = res.t100 + 20`.
3. Temps : à la **première** application de cet appel, si `reinit === true` :
   `etat.t = T_DEBUT ; camAuto = true ; camMode = null ; paraSuivi = 0`. Sinon
   (et à la seconde application) : `fraction !== null ? etat.t = tempsDepuisFrise(Math.min(1, fraction)) : etat.t = Math.min(etat.t, etat.tSol)`
   (pas de recalage du temps à la seconde application si `reinit`).
4. `etat.paraSuivi %= res.N` ; si `reinit` (première application) : `definirLecture(true)`.
5. Scène (si `etat.scene`) : clé `[zL, zW, zone, etat.zone?.la, etat.zone?.lo, ...(etat.zone ? [axe, cE, cN] : [])].join()` ;
   si elle diffère de `etat.cleScene` : `scene.reconstruire()` et mémoriser ;
   puis `scene.majDonnees(avecPlan ? couleurPara : null)`.
6. `afficherMarqueurs()` ; `afficherBilan()` ; `synchroniserReglages()` ;
   si `avecPlan` : `appliquerResultatsPlan()` ; `majBoutonsCamera()`.
7. `sauverReglages()` ; `emettre('resultats', { partiel })`.

Indicateur : `app.js` crée `<span id="calc" class="h" hidden>Calcul en cours…</span>`
dans `header .r` et l'affiche sur l'événement `calcul`. L'interface n'est jamais
bloquée.

## 4. API exportée par module

Signatures en JavaScript ; `→` = valeur renvoyée. Les objets de travail
internes (vecteurs, caches) ne sont pas exportés.

### 4.1 calcul-physique

`src/calcul/aleatoire.js`
- `creerAleatoire(graine) → () => number` (Ge)
- `tirageNormal(alea) → number` (OE)
- `quantileTrie(tab, p) → number` (TE)
- `mediane(tab) → number` (dU) ; `moyenne(tab) → number` (go)

`src/calcul/air.js`
- `densiteAir(alt)` (Dc), `K_VOILE` (OU), `vitesseDescente(masse, alt = 0)` (hc),
  `RAYON_VOILE` (lc), `RAYON_AIR_ENTRAINE` (Tp), `VOLUME_AIR_ENTRAINE` (dp).

`src/calcul/vent.js`
- `profilVent(params, mode) → (h, sortie) => sortie` (YE ; `mode == "mesure"`
  ignore la couche ; `sortie` reçoit `{a, c}`).
- `champRafales(params, alea) → (x, c, h, t, ventHoriz, sortie) => void` (Np).

`src/calcul/saut.js`
- `trajectoireSaut(params, vent, rafales, x0, c0, vc0, masse, tSortie, derive, pas, sol, enregistrement) → { x, c, z, t, vx, vc, vh, ouv, hO, xO }` (Sc)
- `calculEquipage(params, graine, sol) → { V, np, Ls, nom, xV, cAx }` (Yp)
- `simulerLargage(params, graine, enregistrer, sol) → { J, V, np, Ls, nom, xV, cAx }` (dE)

`src/calcul/securite.js`
- `NORMES_VENT_EPC` (NE) ; `limiteVentSol(params) → {v} | {n: true} | {h: true, min}` (qp).

`src/calcul/bilan.js`
- `pointRegroupementReglages(params) → {x, c}` (Vp)
- `calculerBilan(params, graine, sol, bois, crochet) → res` (kc ;
  `crochet(J, simulation) → J`).

`src/calcul/moteur.js`, `calcul.worker.js`, `client.js` : §3.

### 4.2 calcul-plan

`src/donnees/unites.js` : `ORDRE_UNITES` (mc), `NOMS_UNITES` (Oc, gelé ; la
copie modifiable est `etat.nomsUnites`), `ROLES_CLES` (qE), `COULEURS_UNITES`
(uc = PAL), `compagnieExemple() → paras[]` (VU).

Un para : `{ id, f (fonction), u (unité), g (groupe), r (rôle : chef|radio|sante|appui|para), b (binôme), s (rang de commandement, 0 = aucun) }`.

`src/calcul/plan/effectif.js`
- `unitesTriees(L) → string[]` (qU) ; `groupesSautant(L) → para[][]` (TU) ;
  `couleurUnite(unites, u) → string` (ui) ;
  `lireTableauEffectif(texte) → [paras, lignesIllisibles]` (HA) ;
  `tableauEffectif(L) → string` (f).

`src/calcul/plan/repartition.js`
- `ordonnerAvion(paras, unites, portes) → id[]` (Jp)
- `repartirAvions(L, nAv, mode, ordre, portes, cap = 116) → id[][]` (JU)
- `indexPlaces(av) → Map<id, [k, i]>` (JE)
- `affecterParas(J, plan) → J'` (fU : `plan.L`, `plan.av`, `plan.abs`)
- `partsParRole(plan) → [{r, c, tot, max}]` (Yc)
- `commandement(plan, sauts, unites) → [{u, titulaire, present, releve, vide}]` (ZU ; `sauts` = objets ayant `p`)
- `ecartsBinomes(J) → [{a, b, d}]` (Vc)

`src/calcul/plan/sol.js`
- `pointsRegroupement(J, plan, params, unites) → { [u]: {x, c, main?} }` (Tc)
- `rejoindre(saut, R, params)` (PU, mutation)
- `tiragesRegroupement(params, plan, PR, unites, sol, bois, graine, n = 24) → sauts[][]` (dc ; sauts complets, compactés par le moteur)
- **Forme compacte** (planCalc.tirages) : `[[{ id, u, perdu, tr }]]`.
- `regroupesAvant(tirages, u, t) → number` (fE, sur forme compacte : `o.u`)
- `tempsPret(tirages, u, seuil, effectif) → number` (Nc, forme compacte)
- `croisements(J) → number` (qc) ; `positionEnMarche(saut, t) → [x, c]` (fp) ;
  `couverture(J, params, t, porteeArmes, porteeAutres) → secteurs[]` (Jc)

`src/calcul/plan/objectif.js`
- `carteItineraires(depart, ter, bois, dansCarte, marche, nuit, demiCote = 2600, pas = 40) → (x, c) => {t, d, mont, L} | null` (fc)

`src/calcul/plan/materiel.js`
- `COLIS_DEFAUT` (vp) ; `recupererColis(J, plan, params, V, PR) → colis[]` (Pc)

`src/calcul/ephemerides.js`
- `hauteurSoleil(ms, la, lo)` (ia), `hauteurLune(ms, la, lo)` (LU),
  `fractionEclairee(ms)` (Wc), `lumiereDuJour(hauteur)` (zU) ; internes
  exportables : `RAD, joursJ2000, OBLIQUITE, ascensionDroite, declinaison, coordSoleil, coordLune, hauteurAstre`.

### 4.3 terrain

`src/terrain/cadre.js` (pur, importé par le Worker)
- `metresParDegreLat(latRad)` (Lp), `metresParDegreLon(latRad)` (_c)
- `completerZone(zone) → zone` (LE, ajoute mla, mlo, hx, hy)
- `versLocal(zone, la, lo) → [E, N]` ($c) ; `versGeo(zone, E, N) → [la, lo]` (AC)
- `repereZone(params) → { en(x, c) → [E, N], loc(E, N) → [x, c] }` (zp)
- `cleZone(params, zone) → string` (= `e.cle()` : `params.zone + (zone ? zone.la + "," + zone.lo : "")`)

`src/terrain/echantillon.js` (pur, importé par le Worker ; **n'importe pas zones.js**)
- `altitudeZone(zone, E, N)` (ZE)
- `interfaceTerrain(params, zone) → { z, F, ref, ter(x, c), bois(x, c), blobs?, strips? }` (bU ; terrain école : graine 77)
- `zonePourCalcul(zone) → objet sérialisable | null`

`src/terrain/zones.js` : `ZONES` (bc/PE ; `ger`, `wright` ; `img`, `mask` importés
en `?raw` : `zone_ger_photo.txt`, `zone_ger_bois.txt`, `zone_wright_photo.txt`,
`zone_wright_bois.txt`) complétées au chargement par `completerZone`.

`src/terrain/chargement.js` (DOM : Image, canvas, fetch, FileReader)
- `chargerImage(src) → Promise<Image>` (vc) ; `preparerZone(zone) → Promise<zone>` (ga)
- `URL_WMS_IGN` (WU) ; `lireCommeDataURL(blob)` (Xc)
- `zoneDepuisIGN(la, lo, taille, progres) → Promise<zone>` (BC)
- `zonePourFichier(zone, reglages) → { nom, texte }` (contenu de `#zsv` : sans `im` ni `bits`, `reg: {cE, cN, zL, zW, axe}`)
- `lireFichierZone(texte) → { zone, reg }` (validations de `#zfi` ; lève sinon ; zone complétée par `completerZone`, pas encore décodée)

### 4.4 Scène (scene-objets et scene-moteur)

`src/scene/outils.js` : `base64VersTampon(b64)` (Zy), `textureCanvas(l, h, dessin)` (Aa),
`colorer(geom, couleur)` (eo), `placer(geom, x, y, z, rx = 0, ry = 0, rz = 0)` (So).

`src/scene/a400m.js` : `creerA400M() → { modele (Group, = proto), lampe, soute, materiauHelice, disque, feu(vert) }` (gp).
Le `modele` a **un seul enfant** : le groupe du corps (c d'origine).

`src/scene/paras.js` : `geometriePara(enMarche)` (ec), `geometrieVoile(leger)` (ap).

`src/scene/terrain3d.js` : `TAILLE_SOL` (FU), `creerTerrain(leger) → { groupe, construire(reglages, terrain), alleger(), lointain, collines }` (Gp ; `construire` = build(BA, JB)).

`src/scene/ciel.js` : `creerCiel() → { maillage, uniformes }` (Ep ; uniformes `n`, `s`, `t`).

`src/scene/autresAvions.js`
- `construireMaquette(id) → { proto, env } | null` (id `"c130"` ou `"c160"`)
- `appliquerMaquettes(avions, ids)` : `ids[k]` = identifiant de maquette ou
  `null` (A400M) pour l'avion `k` ; reprend `maquette()` d'ext.js (ajout du
  clone nommé `alt-<id>`, visibilités, `avions[k].corps.visible = !maquette`,
  feux `nav` à `±env` ou `±21.2`).
- `tournerHelices(avions, dt)` (boucle `tourne` d'ext.js, appelée à chaque image).

`src/scene/scene.js` — `creerScene() → scene | null` (vy). Si WebGL échoue :
écrit le message d'origine dans `#msg` et renvoie `null`. L'objet `scene`
(= `etat.scene`) :

| Propriété / méthode | Origine | Rôle |
|---|---|---|
| `renderer`, `scene3d`, `camera`, `controles`, `conteneur` | re, sc, cam, oc, v | objets Three et `#v` |
| `soleil`, `hemi`, `ciel`, `terrain`, `a400m` | su, he, SK, TE, AV | lumières et sous-objets |
| `avions[k] = { groupe, helices, corps }` | pl[k] = {o, h} | 8 avions ; `corps` = `groupe.children[0]` |
| `instances = { sol, mar, voi, gai }` | I | paras au sol, en marche, voiles, gaines |
| `poser`, `groupeZone`, `repere`, `drapeau`, `fumees`, `materiauLigne` | pt, zo, pr, dr, fu, lT | |
| `afficherTrajectoires` (bool) | trjOn | case `#traj` |
| `pret`, `precedent`, `regardLisse`, `visee` | ready, prev, ly, lk | état caméra |
| `reconstruire()` | rebuild | brouillard, terrain, contour de ZMT, entrée |
| `majDonnees(couleurPara)` | data | repère de regroupement, couleurs des posers (`couleurPara(saut)` si plan actif, sinon vert/orange), trajectoires |
| `nuit(b)` | night | |
| `afficherPlan(PR, arrivees, objectif, unites, couleur(u), nom(u), colis)` ; `afficherPlan(null)` efface | plan | mâts, itinéraires, objectif, colis |
| `redimensionner()` | rs | |
| `appliquerMaquettes(ids)` | (ext maquette) | délègue à autresAvions |

Placement : `scene.js` écoute `pointerdown`/`pointerup` du canevas ; si
`etat.placement` est non nul et que le pointeur a bougé de ≤ 8 px, il lance le
rayon, intersecte le plan horizontal `y = terrain.ter(0, 0)` et émet
`emettre('terrainTouche', { x, c })` (x = point.x, c = point.z, non arrondis).
Toute la logique (bornes, arrondis, mutations) est dans `ui/app.js` (§4.5).

`src/scene/cameras.js`
- `MODES_CAMERA` (Xy), `construireBoutonsCamera()` (#cam, #sui, gestionnaire),
  `majBoutonsCamera()` (lU), `vec(x, y, z)` (Dt), `cibleCamera(mode) → Vector3` (yp),
  `decalageCamera(mode) → Vector3` (Mp), `choisirCamera(mode, transition)` (Oe),
  `cameraAutomatique() → mode` (AM), `brancherCameras(scene)` (regard « yeux »
  par glisser, événement `start` des commandes : camAuto faux si mode posé,
  `camTransition = 1`).

`src/scene/animation.js`
- `avionCourant()` (Ec), `positionAvion(k)` (Ba), `positionTrajectoire(saut, sortie, t = etat.t)` (wU),
  `placeAuRegroupement(i)` (wp), `positionPara(saut, i, sortie)` (nc)
- `animer(dt)` (Qc) : ne fait la partie 3D que si `etat.scene` et `etat.res` ;
  appelle `majHud()` (ui/chronologie) si `etat.res`.
- `demarrerBoucle()` (Dp + cp, Cp, xU, lE) : chaque image : `tournerHelices`, puis
  si `!etat.figee` : avance de `etat.t` (#vit), `animer(dt)`, qualité adaptative
  (`renderer.setPixelRatio(1)`, `terrain.alleger()`, ratio 0,75 et ombres
  coupées, `redimensionner()`), et toutes les 400 ms `emettre('tempsLent')`.

`src/scene/rose.js` : `dessinerRose()` (BM).

### 4.5 Interface (ui)

`src/ui/outils.js`
- `$(sel)`, `echapper(s)` (hB/esc), `nombre(v, d = 0)` (et/nf, « – » si non fini),
  `nombreBrut(v, d = 0)` (RB), `minutesOuJamais(s)` (Wp), `dateCourte(d)` (bp/dt),
  `heurePlusH(s)` (ao), `versDatetimeLocal(d)` (Xp), `duree(s)` (gc),
  `pointCardinal(cap)` (zy), `formatCap(cap)` (KU), `formatVent(v)` (oc),
  `preparerCanvas(canvas, hauteur, largeurDefaut = 300) → [ctx, l, h]` (N ; jp avec 290),
  `telecharger(nom, donnees, type) → Promise` (z ; **lève** en cas d'échec, l'appelant écrit son message),
  `telechargerSimple(nom, texte, type)` (lien direct, utilisé par le plan de chargement).

`src/ui/reglages.js`
- `SITUATIONS_DEPART` (Rp), `PANNEAUX` (pp), `BLOCS_SPECIAUX` (ac)
- `construireReglages()` : #g complet + événements (`input`, `click` data-k,
  `toggle` des details, `#pre`, `#raz`, `#traj`, `#place`, `#zign`, `#zsv`,
  `#zop`, `#zfi`, `#zpl`).
- `synchroniserReglages()` (ta) ; `changerReglage(cle, valeur)` (Ic).

`src/ui/bilan.js` : `construireBilan()` (rp + #cop + écoute `tempsLent`),
`afficherBilan()` (Wy), `dessinerPosers()` (cc), `dessinerMontee()` (hU),
`chiffresBilan()` (Fp), `verdict()` (Kp).

`src/ui/chronologie.js` : `PART_AVANT_SOL` (Di), `tempsDepuisFrise(f)` (xp),
`friseDepuisTemps(t)` (Cc), `definirLecture(b)` (ea), `construireChronologie()`
(#tl, #play, barre d'espace), `afficherMarqueurs()` (by), `majHud()`.

`src/ui/app.js`
- `recalculer(options)` (§3.5)
- `definirNuit(b)` (setNuit) ; `afficherPanneau(id)` (mi) ; `afficherMessage(texte)` (Rt)
- `changerZone(mode)` (SU ; `mode` : `true` (garder dimensions école), `"garde"`
  (ne pas recentrer, pas de reinit), `undefined`)
- `basculerPlan()` (Bpl) ; `changerPhase(jouer, garde = false)` (phase d'ext.js :
  maquettes = `scene.appliquerMaquettes(ids)` avec `ids[k] = AERONEFS[typeAvion(k)].m3d ?? null`)
- `texteLumiere()`, `synchroniserNuit()` (lumiere, syncNuit, compteur de 3 bascules)
- `vueTemporaire3D()` (vue3d)
- `demanderPlacement(placement, message)` : remplace `e.placer` (mode
  `"rappel"`), `#zpl` (mode `"zone"`) et `#place` (mode `"regroupement"`) :
  sans scène → message « Cette action demande l'affichage 3D. » (mode rappel) ;
  sinon `etat.placement = placement`, `camAuto = false`,
  `choisirCamera("zone", true)`, `afficherPanneau("v")`, `afficherMessage(message)`.
- Écouteur `terrainTouche` (logique de `pointerup` d'origine) :
  - rappel : `placement = null`, message effacé, si `|x| < 2500 && |c| < 2500` :
    `rappel(Math.round(x), Math.round(c))` puis si `etat.mobile` `afficherPanneau("p")` ;
  - zone : `[E, N] = etat.terrain.F.en(x, c)`, `placement = null`, message
    effacé, si `|E| < 1900 && |N| < 1900` : `cE, cN` arrondis, `prLibre = false`,
    `synchroniserReglages()`, `recalculer()` ;
  - regroupement : si `|x| < 5500 && |c| < 5500` : `prLibre = true`, `prX, prC`
    arrondis, `placement = null`, message effacé, `synchroniserReglages()`,
    `recalculer()`.
- `vivreSaut(i)` (e.yeux) : `paraSuivi = i`, `t = res.J[i].te - 6`, `camAuto = false`,
  `choisirCamera("yeux", false)`, `definirLecture(true)`, `afficherPanneau("v")`.

### 4.6 Plan (remplace l'objet `At` / la fonction `eC`)

`src/plan/persistance.js`
- `CLE_PLAN = "largage-a400m-plan"`, `CLE_REGLAGES = "largage-a400m-2"`,
  `CLE_MODELES = "largage-a400m-modeles"` (et `CLE_MODELES + "-sup"`),
  `CLE_METEO = "largage-a400m-meteo"` — **mêmes clés** que l'original.
- `lireJSON(cle, defaut)`, `ecrireJSON(cle, valeur)` (erreurs ignorées)
- `chargerReglages() → reglages` ; `sauverReglages()` (avec
  `avions/paras = etat.reglagesHorsPlan` si le plan est actif)
- `planDefaut() → plan` (A) ; `chargerPlan() → plan` ; `sauverPlan(plan)` ;
  `lirePlanFichier(texte) → plan` (validation de `#pif` ; lève sinon).

Structure de `etat.plan` (objet B, enregistré tel quel) :
`L` (paras engagés), `Lall` (tous), `actifs` (unités engagées ou null = toutes),
`nAv`, `mode` (`equilibre`|`bloc`), `ordre` (unités), `av` (ids par avion, `null`
= place vide), `abs` (avions manquants), `cote`, `main` (regroupements imposés),
`cleMain`, `bl`, `eg`, `colis`, `obj` ({x, c, z}), `T`, `pa`, `pi`, `seuil`,
`tenu`, `vol`, `emb`, `asl` ; ajouts d'ext.js : `types`, `noms`, `typeAv`,
`avType[8]`, `avMode[8]`, `cab` (A400M : `{v: 2, type, cables, seq}`), `cabOff`.

`src/plan/plan.js`

| Export | Origine | Rôle |
|---|---|---|
| `ONGLETS` | c | `[["eff","Effectifs"],["aer","Aéronefs"],["ordre","Ordre de saut"],["avions","Répartition"],["zone","Zone"],["heure","Horaire"],["meteo","Météo"],["largage","Largage"],["sol","Au sol"],["obj","Objectif"],["mat","Matériel"],["exp","Échanger"]]` + module de chaque onglet |
| `initialiserPlan()` | eC | `etat.plan = chargerPlan()`, `#pp` = `<div id="pt" role="tablist">…</div><div id="pc"></div>`, écouteurs délégués |
| `activerPlan(b)` | At.set | `planActif = b`, `selectionOrdre = null`, `b` faux → `scene?.afficherPlan(null)` |
| `unitesEngagees()` | U | |
| `nomUnite(u)` | s, nomU | `etat.nomsUnites[u] \|\| u` |
| `appliquerNomsUnites()` | noms | recopie `plan.noms` dans `etat.nomsUnites` |
| `effectifUnite(u)` | I | |
| `pastilleUnite(u)` | H | `<i class="pu" style="background:…">` avec `couleurUnite(unitesEngagees(), u)` |
| `couleurSection(u)` | coulU | `COULEURS_UNITES[k % 8]`, `#6b7778` si absente |
| `couleurPara(saut)` | couleur | `couleurUnite(unitesEngagees(), saut.p?.u)` |
| `segment(cle, titre, valeurs)`, `curseur(cle, titre, min, max, pas, format)`, `alerte(texte, ok)` | w, M, y | HTML |
| `sauverPlanCourant()` | sauver, p | |
| `recalculerPlan()` | K, recalc | `sauverPlan` ; `rendre()` ; `recalculer()` |
| `repartirAuto()` | r | `av = repartirAvions(L, nAv, mode, ordre, reglages.portes, capaciteMax())` ; `placerDansSieges()` ; `abs` filtré ; `selectionOrdre = null` |
| `majPlan()` | maj | `repartirAuto()` puis `recalculerPlan()` |
| `remplacerEffectif(L)` | b | (capacité **116** codée en dur comme l'original) |
| `objectifCourant()` | h | |
| `preparerCalcul()` | R + h | avions/paras dans `etat.reglages`, `main`/`cleMain`, `objectifCourant()` |
| `appliquerResultatsPlan()` | F (affichage) | `scene?.afficherPlan(PR, arrivees, objectifCourant(), unitesEngagees(), u => couleurUnite(…), nomUnite, colis)` puis `rendre()` |
| `rendre()` | L, rendre | voir §6 |
| `dessiner()` | W, dessin | `onglet.dessiner?.()` |
| `heureH() → Date \| null` | H | |
| `coordonnees() → [la, lo]` | coord, l | |
| `capaciteZone()` | maxN | `etat.res?.maxN` |
| `zoneReelle()` | zoneReelle | |

Interface d'un onglet (`src/plan/onglets/*.js`, export nommé `onglet`) :

```js
export const onglet = {
  id: "sol", titre: "Au sol",
  besoinCalcul: true,          // si vrai et etat.planCalc nul : rendre() affiche <p class="h">Calcul en cours…</p>
  rendu() {},                  // → HTML placé dans #pc
  apresRendu() {},             // facultatif, après insertion dans le DOM
  dessiner() {},               // facultatif : canevas (#pg, #pn)
  clic(bouton, evt) {},        // facultatif → true si traité
  changement(cible) {},        // facultatif (événement change)
  saisie(cible) {},            // facultatif (événement input hors data-r)
  touche(evt) {},              // facultatif (keydown)
};
```

`besoinCalcul: true` pour `ordre`, `avions`, `sol`, `obj`, `mat`, `heure`.
`reglagesIntegres.js` exporte `ongletZone` et `ongletLargage` (même interface).

`src/plan/exports.js` : `EXPORTS = { plan, csv, geo, fiche }`, `exporterPlan()`,
`exporterOrdreDeSaut()` (= `exporterPlanChargement()` de cabines.js : c'est le
comportement réel d'origine, `window.__A400.csv` étant toujours défini ;
l'ancien code `ordre_de_saut.csv` était inatteignable et n'est pas repris),
`exporterGeoJSON()`, `exporterFiche()`. Échec de `telecharger` → `#xm` :
« L'enregistrement n'a pas été accepté ici. Utilise le fichier HTML hors ligne. »

`src/plan/cabines.js` (volet interface) : `typeColonne()`, `typeAvion(k)`,
`modeAvion(k)`, `capaciteMax()` (X.cap), `capaciteType()` (X.capType),
`configA400M()`, `configurerA400M(type)`, `disposition(k)`, `sequences(k)`,
`carteSieges(k)`, `places(k)`, `placerDansSieges()` (X.apresAuto), `sansSiege()`,
`echangerPlaces(a, b)`, `basculerSiege(k, cle)`, `exporterPlanChargement()`,
`dessinerParking()`, `normes() → string[]`, `etatCabines` (`{ mode, sel, message }`),
`brancherCabines()` (écouteurs document de glisser-déposer et de clic sur `.parkg`).

`src/donnees/aeronefs.js` : `MAX_AVIONS` (8), `CAPACITE_A400M` (116), `plage(a, b)`,
`AERONEFS` (AVT), `estC130(type)`, `CADENCES` (CAD), `cabineA400MOrigine()` (CFG0).

`src/donnees/modeles.js` : `ROLES`, `ARMES`, `PREFIXES`, `poste()`,
`modelesOrigine()`, `bibliotheque()` (LIB chargée et fusionnée au premier
appel), `sauverBibliotheque()`, `modele(id)`, `resumeRoles(L)`,
`SITUATIONS_TYPES`, `ajouterModele()`, `dupliquerModele(id)`,
`supprimerModele(id)`, `retablirModeles()`.

Onglets du volet interface :
- `effectifs.js` : `onglet`, `rafraichirEffectifs()`, `synchroniserEffectif()`,
  `basculerUnite(u)`, `composerSituation(cle)`, `ajouterSection(idModele, nom)`,
  `retirerSection(u)`, `ajouterPara(u, f, r, g)`, `retirerPara(id)`, `modeleDeSection(u)`.
- `aeronefs.js` : `onglet`, `rafraichirAeronefs()`, `changerAppareil(type)`,
  `changerAppareilAvion(k, type, mode)`.
- `meteo.js` : `onglet`, `rafraichirMeteo()`, `recupererPrevision()`,
  `appliquerPrevision()`, `brancherMeteo()`.
- `reglagesIntegres.js` : `PANNEAUX_PAR_ONGLET`, `integrerReglages()`,
  `ongletZone`, `ongletLargage`, `apresRenduOnglet(id)`.

## 5. Nouvelle organisation des onglets de planification

Ordre : **Effectifs, Aéronefs, Ordre de saut, Répartition, Zone, Horaire, Météo,
Largage, Au sol, Objectif, Matériel, Échanger** (identifiants `eff, aer, ordre,
avions, zone, heure, meteo, largage, sol, obj, mat, exp`). L'onglet initial
reste `eff`. Le bouton « Modifier les effectifs » de l'onglet Ordre de saut
garde `data-t="eff"`.

**Effectifs** (`<div id="effx">`, unités seulement, plus rien sur les avions) :
1. Vue bibliothèque si ouverte (inchangée).
2. Tableau d'une ligne « Paras engagés | n sur total ».
3. Situations types (boutons `data-pre`, note).
4. Sections (pastille `couleurSection`, nom modifiable, engagée/non engagée
   `data-un`, détail, suppression, ajout de para).
5. Ajouter une section ; message éventuel.
6. Note : « Un effectif complet peut aussi se coller dans l'onglet Échanger. »

**Aéronefs** (`<div id="aerx">`) : tout l'ancien onglet Cabines et la partie
avions de l'ancien onglet Effectifs, dans cet ordre :
1. `<h3>Appareil de la colonne</h3>` et boutons `data-avt` (sans la ligne de
   source, reprise plus bas par type).
2. `<h3>Avions <small>nombre d'avions dans la colonne</small></h3>`, boutons
   `data-s="nAv"`.
3. Tableau : paras engagés, paras par avion (moyenne), capacité d'un avion
   (`capaciteMax()` sièges actifs) ; alertes « La ZMT accepte… » et « Très peu
   de paras par avion… » ; note « Le nombre d'avions agit sur toute la
   planification. »
4. Puis le contenu de `renderCab` d'origine : `<h3>Cabines <small>vue de dessus,
   porte vers le bas</small></h3>`, sources par type, appareil et configuration
   avion par avion, note de vitesse commune, configuration A400M, cadences ETAP,
   normes, mode d'action sur les sièges, sélection, message, chargement
   automatique, plan de chargement (Excel), `#cabmap`, remplissage par section,
   sans siège, câbles A400M, ordre de sortie, note finale.

Le dessin du parking `#park` s'affiche quand l'onglet `aer` est actif (classe
`#v.park`, ex-`cab`). Les autres onglets gardent leur contenu d'origine.

## 6. `rendre()` et crochets ajoutés par ext.js

`rendre()` (L d'origine + crochet `X.tab`) :
1. Si `!etat.planActif` : rien.
2. `aria-selected` des boutons `#pt`.
3. Ne pas redessiner si l'élément actif est dans `#pc` et est un curseur
   (`type == "range"`) pendant une manipulation (`curseurEnCours`) sur le même
   onglet, ou une `TEXTAREA`.
4. `appliquerNomsUnites()` (avant le rendu, pour que les noms soient à jour).
5. Mémoriser `data-r` de l'élément actif et `scrollTop` de `#pp` ;
   `#pc.innerHTML = besoinCalcul && !etat.planCalc ? placeholder : onglet.rendu()` ;
   `#pc.dataset.t = id` ; restaurer le défilement et le focus du curseur.
6. `onglet.apresRendu?.()` ; `dessiner()`.
7. `apresRenduOnglet(id)` (reglagesIntegres.js), ordre fixé :
   a. `#pp.dataset.gt` = id si `id` ∈ {zone, meteo, largage, sol} (sinon
      supprimé) et ouverture des `details` de `#g` d'indices
      `PANNEAUX_PAR_ONGLET[id]` (zone [0], meteo [2], largage [1, 3, 4], sol [5]) ;
   b. `#v.classList.toggle("park", id == "aer")` ; si `id == "aer"` ou
      `#app` n'a pas la classe `jeu` : `dessinerParking()` ;
   c. `synchroniserNuit()` (peut appeler `definirNuit` → `recalculer()`,
      asynchrone) ;
   d. `#jn` (s'il existe) ← `texteLumiere()` ;
   e. si `id == "largage"` et `#jn` : insérer après `#jn` les `normes()` en
      `<p class="al">`.

Délégation d'événements sur `#pp` (plan.js) — **ignorer tout événement dont
la cible est dans `#g`** (réglages intégrés, gérés par ui/reglages.js) :
- `click` : `data-t` (changer d'onglet : `onglet = t`, `selectionOrdre = null`,
  `#pp.scrollTop = 0`, `rendre()`), `data-s` (segment : `plan[s] = isNaN(v) ? v : +v` ;
  si `s == "cote"` : `main = {}` ; sinon si `nAv × capaciteType() < L.length`
  alors `nAv = ceil(L.length / capaciteType())`, `repartirAuto()`, `colis.av`
  bornés ; puis `recalculerPlan()`), sinon `onglet.clic(bouton, evt)`.
- `input` : `data-r` (curseur : `plan[r] = +valeur`, `curseurEnCours = true`,
  texte de l'`output` : chiffres remplacés, sauf `seuil`, `bl`, `eg` → `valeur + " %"` ;
  après 140 ms sans mouvement : `curseurEnCours = false`, `sauverPlanCourant()`,
  `recalculer()`), sinon `onglet.saisie?.(cible)`.
- `change` : `onglet.changement?.(cible)` (synchrone ; effectifs.js et
  aeronefs.js diffèrent eux-mêmes leur traitement par `setTimeout(…, 0)` comme
  ext.js).
- `keydown` : `onglet.touche?.(evt)`.

Écouteurs hors `#pp` : cabines.js (`document` : `pointerdown`, `pointerup`,
`click` sur `.parkg`, y compris `#park` dans `#v`) ; app.js (`document`,
**phase de capture** : `data-pr`, `#po`, `#zpl`, `#place` →
`setTimeout(vueTemporaire3D)` ; `#oeil` → `setTimeout(() => changerPhase(true, true))`) ;
meteo.js (`#g` `input`/`click` → `rafraichirMeteo` différé si `data-gt == "meteo"`).

## 7. Pièges repérés

1. **avions/paras imposés par le plan** : `preparerCalcul()` écrit
   `reglages.avions = plan.av.length` et `reglages.paras = max(2, …)` ; les
   valeurs hors plan sont gardées dans `etat.reglagesHorsPlan` (première fois
   seulement) et ce sont elles qu'on enregistre (`sauverReglages`) et qu'on
   restaure si le plan est désactivé (`basculerPlan`).
2. **Objectif muté avant le calcul** : `objectifCourant()` recrée `plan.obj`
   quand la clé de zone change ; à faire côté interface avant de copier le
   plan pour le Worker (sinon le moteur et l'interface divergent).
3. **`main` remis à zéro** quand `cleZone` change (`plan.cleMain`), dans
   `preparerCalcul()`.
4. **Noms d'unités mutables** : `etat.nomsUnites` (ex-`Oc`) est enrichi par
   `plan.noms` et par `composerSituation` ; les anciens noms ne sont jamais
   effacés (comportement d'origine).
5. **Deux couleurs d'unité** : `couleurUnite` (`#ccc` si absente, rang dans
   `unitesEngagees()`) pour le plan et la scène ; `couleurSection` (`#6b7778`,
   rang dans `ordre` filtré par `L`) pour Effectifs et cabines.
6. **Capacités** : `repartirAuto` utilise `capaciteMax()` ; le segment `nAv` et
   `synchroniserEffectif` utilisent `capaciteType()` ; `basculerUnite` et
   `remplacerEffectif` gardent **116** en dur ; `composerSituation` utilise
   `capaciteType()`. Ne pas « harmoniser ».
7. **Crochet du bilan** : `calculerBilan` remplace `J` par les seuls sauts
   affectés (avions manquants exclus) ; `res.N` compte ces sauts. Le bilan hors
   plan n'a pas de champ `p`.
8. **Ordre des tirages** : ne jamais intercaler un appel à `alea()` ; le
   bilan tire aussi `max(8, ceil(600 / paras))` simulations à graines
   `graine × 31 + w × 977 + 5` ; les tirages au sol utilisent
   `graine × 17 + q × 131 + 3` et un générateur `graine + 99` consommé para par
   para. Le terrain école tire ses bois avec la graine 77, l'arbre 3D avec 4, la
   texture du sol avec 21, les collines avec 9, les instances d'arbres avec 5.
9. **Démarrage avec une zone réelle enregistrée** : le premier calcul se fait
   avec `zone = "ecole"` puis les réglages sont restaurés et la zone est
   chargée (`changerZone("garde")`) — l'entrée du calcul doit donc être copiée
   de façon synchrone.
10. **Calcul asynchrone** : entre une modification et le résultat, `etat.res`
    et `etat.planCalc` décrivent l'état précédent (rendus défensifs, §0).
    `heureH()`, `texteLumiere()`, `synchroniserNuit()` renvoient null/ne font
    rien tant que `planCalc` est nul.
11. **synchroniserNuit** peut relancer un calcul pendant `apresRenduOnglet` ;
    garder le compteur de bascules (3 au plus, remis à 0 quand la nuit
    calculée égale `etat.nuit`).
12. **Rendu bloqué** pendant le glisser d'un curseur et quand une zone de
    texte a le focus (sinon le curseur ou la saisie sont perdus).
13. **`#g` déplacé dans `#pp`** : les écouteurs de ui/reglages.js restent sur
    `#g` ; la délégation de plan.js doit ignorer ce qui vient de `#g` ; le CSS
    affiche les panneaux selon `#pp[data-gt]` (ne pas changer ces noms :
    zone, meteo, largage, sol) et masque `avions`, `paras`, `prPos`, `prCote`,
    `#place` dans `#pp`.
14. **Phase Préparer** : `etat.figee = true` (l'animation ne tourne pas) ;
    `vueTemporaire3D()` la débloque le temps d'un placement (surveillance de
    `etat.placement` toutes les 300 ms, 600 ms minimum), puis la refige si la
    phase n'est pas « jouer ».
15. **Scène absente** (WebGL refusé) : toutes les fonctions qui touchent la
    scène testent `etat.scene` ; la frise, le bilan et le plan fonctionnent.
16. **Maquettes** : `avions[k].corps` est l'A400M ; les maquettes C-130/C-160
    ne sont construites qu'au passage en phase « jouer » (`changerPhase(true)`).
17. **Feu vert, temps** : `etat.t` démarre à `T_DEBUT` (-12 s) ; la frise est
    cassée à `tSol` (55 % de la largeur) ; vitesse « Auto » (#vit = 0) : ×1
    avant `tSol` puis ×30, arrêt net à `tSol` puis à `tFin`.
18. **`res.J[i].rec`** est un `Float32Array` (x, y, z tous les 0,2 s depuis la
    sortie) : `positionTrajectoire` en dépend ; le moteur le produit seulement
    pour la simulation principale (`enregistrer = true`).
19. **Fichiers enregistrés** : `telecharger` tente `window.claude.use("downloads")`
    (Claude) puis un lien ; garder ce comportement (pas une passerelle interne).
20. **Météo** : `appliquerPrevision` passe par `changerReglage` clé par clé
    (chaque appel relance la minuterie de 90 ms : un seul calcul au final).
21. **Changement d'appareil** (`changerAppareil`) appelle
    `changerReglage("vit", …)` et `changerReglage("inter", …)` puis `majPlan()` ;
    `changerAppareilAvion` appelle `placerDansSieges()` puis `recalculerPlan()`.
22. **`F()` d'origine appelé directement** (curseurs du plan, objectif placé,
    colis modifiés, ajoutés ou supprimés) : devient `sauverPlanCourant()` puis
    `recalculer()` (les tirages et itinéraires sont calculés par le moteur).
    `#ht` (heure tenue) : `sauverPlanCourant()` puis `rendre()` seulement, sans
    calcul, comme l'original.

## 8. Ordre de démarrage (`src/main.js`)

1. `import './ui/styles.css'`.
2. `etat.mobile = matchMedia("(max-width:900px),(pointer:coarse)").matches` ;
   `etat.reglages = chargerReglages()` ; `etat.nomsUnites = { ...NOMS_UNITES }` ;
   `etat.meteo = lireJSON(CLE_METEO, null)`.
3. `construireReglages()` (#g) ; `construireBilan()` (#d) ;
   `construireChronologie()` ; `construireBoutonsCamera()` (#cam).
4. `etat.scene = creerScene()` ; si scène : `brancherCameras(etat.scene)`.
5. Écouteurs de app.js : `#tabs`, `terrainTouche`, `calcul` (indicateur),
   `resize` (`dessinerPosers`, `dessinerMontee`, `dessiner`), clic en capture
   (§6).
6. `etat.terrain = interfaceTerrain(etat.reglages, null)`.
7. `initialiserPlan()` ; `integrerReglages()` (#g dans #pp, #park dans #v) ;
   `brancherCabines()` ; `brancherMeteo()`.
8. Zone de départ (bloc d'origine) : `z = reglages.zone ; reglages.zone = "ecole" ;
   synchroniserReglages()` ; si `z != "ecole"` : `reglages.zone = z ;
   copie = { ...reglages } ; recalculer() ; etat.reglages = { ...copie } ;
   changerZone("garde")` ; sinon `recalculer()`.
9. `definirLecture(true)` ; `demarrerBoucle()`.
10. `appliquerNomsUnites()` ; `basculerPlan()` (active le plan, `#app.plan`,
    `#pp` et `#tp` visibles, `paraSuivi = 0`, `recalculer()`, mobile →
    `afficherPanneau("p")`) ; `changerPhase(false)` ; `rendre()`.
