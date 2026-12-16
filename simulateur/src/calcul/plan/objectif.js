// Itinéraires vers l'objectif : carte des temps de marche (Dijkstra sur grille).
// Module pur (utilisable dans le Web Worker).

/**
 * Carte des temps de marche depuis un point de départ (l'objectif) :
 * Dijkstra sur une grille de pas `pas` m couvrant ±demiCote, voisinage 5 × 5
 * réduit, coût selon la pente, les bois (× 0,55) et la nuit (× 0,8) [fc].
 * @param {{x: number, c: number}} depart
 * @param {(x: number, c: number) => number} ter altitude du terrain
 * @param {(x: number, c: number) => boolean} bois présence de bois
 * @param {(x: number, c: number) => boolean} dansCarte case praticable (dans la carte)
 * @param {number} marche vitesse de marche (km/h)
 * @param {boolean} nuit
 * @param {number} [demiCote=2600]
 * @param {number} [pas=40]
 * @returns {(x: number, c: number) => ({t: number, d: number, mont: number, L: number[][]} | null)}
 */
export function carteItineraires(depart, ter, bois, dansCarte, marche, nuit, demiCote = 2600, pas = 40) {
  const n = Math.round((2 * demiCote) / pas) + 1;
  const nCases = n * n;
  const temps = new Float32Array(nCases).fill(1e9);
  const precedent = new Int32Array(nCases).fill(-1);
  const altitude = new Float32Array(nCases);
  const facteur = new Float32Array(nCases);
  const xCase = (k) => -demiCote + (k % n) * pas;
  const cCase = (k) => -demiCote + Math.floor(k / n) * pas;
  const indice = (x, c) =>
    Math.max(0, Math.min(n - 1, Math.round((c + demiCote) / pas))) * n +
    Math.max(0, Math.min(n - 1, Math.round((x + demiCote) / pas)));

  // Facteur de vitesse par case (0 = hors carte) et altitude
  for (let k = 0; k < nCases; k++) {
    const x = xCase(k);
    const c = cCase(k);
    facteur[k] = dansCarte(x, c) ? (bois(x, c) ? 0.55 : 1) : 0;
    altitude[k] = facteur[k] ? ter(x, c) : 0;
  }

  // Tas binaire minimal de paires [temps, case]
  const tas = [];
  const empiler = (t, k) => {
    let i = tas.length;
    for (tas.push([t, k]); i; ) {
      const parent = (i - 1) >> 1;
      if (tas[parent][0] <= tas[i][0]) break;
      [tas[parent], tas[i]] = [tas[i], tas[parent]];
      i = parent;
    }
  };
  const depiler = () => {
    const tete = tas[0];
    const dernier = tas.pop();
    if (tas.length) {
      tas[0] = dernier;
      let i = 0;
      for (;;) {
        let fils = 2 * i + 1;
        if (fils >= tas.length) break;
        if (fils + 1 < tas.length && tas[fils + 1][0] < tas[fils][0]) fils++;
        if (tas[i][0] <= tas[fils][0]) break;
        [tas[i], tas[fils]] = [tas[fils], tas[i]];
        i = fils;
      }
    }
    return tete;
  };

  const vitesse = (marche / 3.6) * (nuit ? 0.8 : 1);
  const kDepart = indice(depart.x, depart.c);
  temps[kDepart] = 0;
  empiler(0, kDepart);

  // Voisinage 5 × 5 sans les déplacements multiples d'un pas élémentaire
  const voisins = [];
  for (let a = -2; a <= 2; a++)
    for (let b = -2; b <= 2; b++)
      if ((a || b) && !(Math.abs(a) % 2 == 0 && Math.abs(b) % 2 == 0)) voisins.push([a, b, Math.hypot(a, b) * pas]);

  while (tas.length) {
    const [t, k] = depiler();
    if (t > temps[k] + 0.001) continue;
    const ix = k % n;
    const ic = Math.floor(k / n);
    for (const [dColonne, dLigne, longueur] of voisins) {
      const jx = ix + dColonne;
      const jc = ic + dLigne;
      if (jx < 0 || jc < 0 || jx >= n || jc >= n) continue;
      const v = jc * n + jx;
      if (!facteur[v]) continue;
      const pente = (altitude[k] - altitude[v]) / longueur;
      const effetPente = Math.exp(-3.5 * Math.abs(pente + 0.05)) / Math.exp(-0.175);
      const tv = t + longueur / (vitesse * effetPente * Math.min(facteur[k], facteur[v]));
      if (tv < temps[v] - 0.001) {
        temps[v] = tv;
        precedent[v] = k;
        empiler(tv, v);
      }
    }
  }

  // Interrogation : temps, distance, montée cumulée et tracé jusqu'au départ
  return (x, c) => {
    let k = indice(x, c);
    const t = temps[k];
    const L = [[x, c]];
    let d = 0;
    if (t >= 1e9) return null;
    while (precedent[k] >= 0) {
      k = precedent[k];
      L.push([xCase(k), cCase(k)]);
    }
    L.push([depart.x, depart.c]);
    let mont = 0;
    for (let i = 1; i < L.length; i++) {
      d += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]);
      mont += Math.max(0, ter(...L[i]) - ter(...L[i - 1]));
    }
    return { t, d, mont, L };
  };
}
