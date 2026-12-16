// Profil de vent et champ de rafales, dans le repère de l'axe de largage.
// Pur : tourne aussi dans le Web Worker.

/**
 * Profil de vent (sol, couche, hauteur) projeté sur l'axe (YE d'origine).
 * @param {object} params réglages (ventDir, ventSol, ventDirH, ventHaut, couche, cBas, cHaut, cDir, cVit, haut, axe)
 * @param {string} [mode] "mesure" = vent connu de l'équipage (la couche est ignorée)
 * @returns {(h: number, sortie: {a: number, c: number}) => {a: number, c: number}}
 *   h : hauteur sol (m) ; sortie.a : composante le long de l'axe, sortie.c : composante latérale
 */
export function profilVent(params, mode) {
  const avecCouche = params.couche && mode != "mesure";
  let points = [{ h: 10, d: params.ventDir, v: params.ventSol }];
  if (avecCouche)
    points.push(
      { h: params.cBas, d: params.cDir, v: params.cVit },
      { h: Math.max(params.cBas + 10, params.cHaut), d: params.cDir, v: params.cVit },
    );
  const hautVent = Math.max(params.haut, 11);
  if (avecCouche) points = points.filter((p) => p.h < hautVent - 5);
  points.push({ h: hautVent, d: params.ventDirH, v: params.ventHaut });
  if (avecCouche) {
    // Transitions de 25 m autour de la couche.
    const bas = params.cBas,
      haut = Math.max(params.cBas + 10, params.cHaut);
    if (bas > 35) points.push({ h: bas - 25, d: params.ventDir, v: params.ventSol });
    if (haut + 25 < hautVent) points.push({ h: haut + 25, d: params.ventDirH, v: params.ventHaut });
  }
  points.sort((p, q) => p.h - q.h);
  // Vent « venant de » d : il souffle vers d + 180.
  const comp = points.map((p) => {
    const ang = ((p.d + 180 - params.axe) * Math.PI) / 180;
    return { h: p.h, a: Math.cos(ang) * p.v, c: Math.sin(ang) * p.v };
  });
  return (h, sortie) => {
    // Sous 10 m : loi logarithmique (rugosité 0,05 m).
    let facteur = 1;
    if (h < 10) {
      facteur = Math.log(Math.max(h, 0.3) / 0.05) / Math.log(200);
      h = 10;
    }
    let k = 1;
    while (k < comp.length - 1 && h > comp[k].h) k++;
    const p0 = comp[k - 1],
      p1 = comp[k] || p0,
      f = p1.h > p0.h ? Math.max(0, Math.min(1, (h - p0.h) / (p1.h - p0.h))) : 0;
    sortie.a = (p0.a + (p1.a - p0.a) * f) * facteur;
    sortie.c = (p0.c + (p1.c - p0.c) * f) * facteur;
    return sortie;
  };
}

/**
 * Champ de rafales spatialement corrélé : 7 ondes, tirages consommés dans l'ordre d'origine (Np).
 * @param {object} params réglages (rafale en %)
 * @param {() => number} alea générateur (consommé : 5 tirages par onde)
 * @returns {(x: number, c: number, h: number, t: number, ventHoriz: number, sortie: {a: number, c: number}) => void}
 */
export function champRafales(params, alea) {
  const ondes = [],
    intensite = params.rafale / 100;
  for (let k = 0; k < 7; k++) {
    const longueur = 60 * Math.pow(1.75, k),
      dir = alea() * 6.283;
    ondes.push([
      (6.283 / longueur) * Math.cos(dir),
      (6.283 / longueur) * Math.sin(dir),
      (6.283 / longueur) * 0.7 * (alea() - 0.5),
      alea() * 6.283,
      alea() * 6.283,
      Math.sqrt(2 / 7),
    ]);
  }
  return (x, c, h, t, ventHoriz, sortie) => {
    const amplitude = intensite * ventHoriz;
    let ra = 0,
      rc = 0;
    if (amplitude > 0)
      for (const o of ondes) {
        // Le champ est transporté par le vent moyen (x - vent × t).
        const phase = o[0] * (x - ventHoriz * t) + o[1] * c + o[2] * h;
        ra += o[5] * Math.sin(phase + o[3]);
        rc += o[5] * Math.sin(phase + o[4]);
      }
    sortie.a = ra * amplitude;
    sortie.c = rc * amplitude * 0.8;
  };
}
