# Notes du volet scene-objets

Fichiers : `src/scene/outils.js`, `a400m.js`, `paras.js`, `terrain3d.js`,
`ciel.js`, `autresAvions.js`.

Vérification : banc de test hors dépôt (Node, faux DOM qui journalise les appels
au canevas, chargeur `?raw`). Les fonctions d'origine (Zy … Ep extraites
d'`app2.js`, `construire()` d'`ext.js`) et les nouvelles produisent des objets
identiques : arbres d'objets, géométries (tous les attributs et index),
matériaux (shaders injectés compris), matrices et couleurs d'instances, et la
même suite d'appels au canevas. Cas testés : para au sol et en marche, voile
normale et allégée, ciel, A400M (et `feu(true)`), terrain école et zone
factice (normal et léger, et `alleger()`), maquettes C-130 et C-160.

## Points à connaître pour les autres volets

1. **Noms des retours** (contrat §4.4) : `creerA400M()` renvoie
   `{ modele, lampe, soute, materiauHelice, disque, feu }` (proto, lampe, soute,
   bl, disc, feu d'origine). `creerTerrain(leger)` renvoie
   `{ groupe, construire, alleger, lointain, collines }` (grp, build, leger,
   far, hm). `creerCiel()` renvoie `{ maillage, uniformes }` (m, u).
2. **`construire(reglages, terrain)`** prend deux arguments, comme le contrat
   (`build(BA, JB)` d'origine). `noms.json` mentionne un troisième argument
   `zone` : il n'existe pas, la zone est lue dans `terrain.z` (avec `im`,
   l'Image de la photo, donc l'interface terrain **du fil principal**).
3. **Feux de navigation** : `appliquerMaquettes` cherche, parmi les enfants
   directs de `avions[k].groupe`, les objets **nommés `"nav"`** et place leur
   `position.z` à `±env` (maquette) ou `±21.2` (A400M), signe conservé. La scène
   (scene-moteur) doit donc nommer ainsi ses feux de navigation, comme à
   l'origine. Le corps A400M masqué est `avions[k].corps` (à l'origine, le
   premier groupe non « alt- » ayant plus de 10 enfants, c'est-à-dire le même).
4. **Chargement des maquettes C-130/C-160** : import **dynamique**
   (`import("../donnees/maquette_c130.json?raw")`) à la première demande, comme
   le demande la consigne du volet (« chargées à la demande … par import
   dynamique, uniquement à l'étape Jouer »). Le contrat parlait d'un import
   statique `?raw` ; le résultat est le même pour l'utilisateur, l'analyse JSON
   reste faite à la première demande. Conséquence : `construireMaquette(id)`
   reste synchrone et renvoie `null` tant que le texte n'est pas arrivé (sans
   mettre `null` en cache) ; `appliquerMaquettes` mémorise son dernier appel et
   **se rejoue toute seule** quand le chargement se termine. L'appelant n'a rien
   à faire de plus. Avec `vite-plugin-singlefile`, l'import dynamique est
   intégré au fichier unique : il se résout en une micro-tâche.
5. **`tournerHelices(avions, dt)`** : `dt` en secondes réelles ; il est borné
   à 0,1 s dans la fonction (comme la boucle `tourne` d'origine). Ne fait
   tourner que les hélices des maquettes visibles d'avions visibles ; celles de
   l'A400M restent gérées par l'animation (scene-moteur).
6. `creerA400M()` décode le tampon à chaque appel (l'original vidait `wi.b64`
   après le premier appel, ce qui interdisait un second appel). À appeler une
   fois et cloner `modele`, comme à l'origine.
7. `terrain3d.js` importe `creerAleatoire` (`src/calcul/aleatoire.js`) et
   `altitudeZone` (`src/terrain/echantillon.js`) : modules purs, sans effet
   au chargement.
