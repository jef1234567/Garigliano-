# Notes du volet terrain

Fichiers : `src/terrain/cadre.js`, `echantillon.js`, `zones.js`, `chargement.js` ;
test `tests/terrain.test.js` (vm sur `app1_raw.js` : Lp, _c, LE, $c, AC, zp, ZE,
bU école et zone factice 9 × 9 avec masque de bois, avec et sans bits, après
`zonePourCalcul` et `structuredClone` : tout est égal).

Aucun besoin hors contrat. Points à connaître pour les autres volets :

1. **`lireFichierZone(texte)`** lève (JSON invalide ou validation échouée) ;
   renvoie `{ zone, reg }` avec `zone` complétée par `completerZone` mais **non
   décodée**. `reg` ne contient que les clés `cE, cN, zL, zW, axe` numériques et
   finies (comme la boucle d'origine `o(B.reg?.[i]) && (BA[i] = B.reg[i])`) :
   l'appelant fait `Object.assign(etat.reglages, reg)` **après** `await
   preparerZone(zone)`, `reglages.zone = "libre"`, `etat.zone = etat.zoneLibre = zone`.
   À l'origine, un échec de `ga` (image illisible) tombait dans le même `catch`
   et affichait « Ce fichier n'est pas une zone enregistrée par ce simulateur » :
   l'appelant doit englober `lireFichierZone` **et** `preparerZone` dans le même
   `try`.
2. **`zonePourFichier(zone, reglages)`** renvoie `{ nom, texte }` ; l'écriture du
   fichier (`claude.use("downloads")` puis lien, message « Enregistrement
   refusé ») reste à l'appelant (`telecharger`).
3. **`zoneDepuisIGN`** renvoie une zone `brut: true` non décodée (appeler
   `preparerZone`) ; `sansBois: true` si la carte des bois manque. Les messages
   d'avancement (« Photo aérienne… », « Relief… », « Bois… ») passent par
   `progres(texte)`.
4. **`zonePourCalcul`** ne copie pas les tableaux (`z`, `lats`, `lons`, `bits`
   sont partagés) : la copie se fait au `postMessage` (clonage structuré). Ne
   pas les muter après l'appel. `bits` est omis s'il est absent.
5. **`zones.js`** importe les photos/masques en `?raw` : il ne s'importe pas sous
   Node (le test n'importe que `cadre.js` et `echantillon.js`). Les fichiers
   texte n'ont pas de saut de ligne final (vérifié).
6. `interfaceTerrain` d'une zone réelle renvoie `z: zone` (l'objet reçu) : dans
   le Worker, c'est la copie sérialisée, sans `im`.
