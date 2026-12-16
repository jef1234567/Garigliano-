// Trajectoire d'un para et simulation d'un largage complet.
// Pur : tourne aussi dans le Web Worker.

import { creerAleatoire, tirageNormal } from "./aleatoire.js";
import { densiteAir, K_VOILE, RAYON_VOILE, VOLUME_AIR_ENTRAINE } from "./air.js";
import { profilVent, champRafales } from "./vent.js";

// Objets de travail réutilisés à chaque pas [Vo, uU].
const ventMoyen = { a: 0, c: 0 };
const ventRafale = { a: 0, c: 0 };

/** Nœuds → m/s. */
const NOEUD = 0.514444;

/**
 * Intègre pas à pas la trajectoire d'un para (chute, extraction, gonflage, descente, gaine)
 * jusqu'au sol (Sc d'origine). Repère : x le long de l'axe, c latéral, z hauteur.
 * @param {object} params réglages (vit, alt, haut, gaine, contre)
 * @param {(h: number, sortie: object) => object} vent profil de vent moyen
 * @param {Function} rafales champ de rafales (x, c, h, t, ventHoriz, sortie)
 * @param {number} x0 position de sortie le long de l'axe
 * @param {number} c0 position latérale de sortie
 * @param {number} vc0 vitesse latérale de sortie
 * @param {number} masse masse équipée (kg)
 * @param {number} tSortie instant de sortie (s après le feu vert)
 * @param {{a: number, c: number}} derive dérive propre sous voile
 * @param {number} pas pas de temps (s)
 * @param {((x: number, c: number) => number) | null} sol hauteur du terrain, null = plat
 * @param {number[] | null} enregistrement reçoit x, z, c tous les 0,2 s
 * @returns {{x: number, c: number, z: number, t: number, vx: number, vc: number, vh: number, ouv: number, hO: number, xO: number}}
 */
export function trajectoireSaut(params, vent, rafales, x0, c0, vc0, masse, tSortie, derive, pas, sol, enregistrement) {
  const vAvion = params.vit * NOEUD,
    rhoRef = densiteAir(params.alt || 0),
    // Coefficient de traînée de la voile ouverte.
    cxVoile = (2 * masse * 9.81) / (1.225 * (K_VOILE * K_VOILE * masse)),
    hLargage = params.haut,
    lestGaine = params.gaine && masse > 105 ? 25 : 0;
  let x = x0,
    c = c0,
    z = hLargage,
    vx = vAvion,
    vc = vc0,
    vz = 0,
    t = 0,
    tEnr = 0,
    dureeGonflage = 0,
    zSol = -1e3,
    compteurSol = 0,
    hOuverture = hLargage,
    tOuverture = 0,
    gaineLarguee = false;
  for (;;) {
    if (enregistrement && t >= tEnr - 1e-6) {
      enregistrement.push(x, z, c);
      tEnr += 0.2;
    }
    // Altitude du sol relue tous les 10 pas, à chaque pas sous 60 m.
    if (z < 60 || compteurSol-- <= 0) {
      zSol = sol ? sol(x, c) : 0;
      compteurSol = 10;
    }
    const hauteur = z - zSol;
    if (t > 1.4 && !dureeGonflage)
      dureeGonflage = Math.max(1.2, Math.min(4, (8 * RAYON_VOILE) / Math.max(20, Math.hypot(vx, vz))));
    const gonflage = t < 1.4 ? 0 : Math.min(1, (t - 1.4) / dureeGonflage),
      cx = 0.55 + (t > 0.7 ? 0.35 * Math.min(1, (t - 0.7) / 0.7) : 0) + cxVoile * gonflage * gonflage * gonflage;
    if (gonflage >= 1 && !tOuverture) {
      tOuverture = t;
      hOuverture = z;
    }
    if (lestGaine && !gaineLarguee && hauteur < 5) gaineLarguee = true;
    const m = gaineLarguee ? masse - lestGaine : masse;
    vent(hauteur, ventMoyen);
    const ventHoriz = Math.hypot(ventMoyen.a, ventMoyen.c);
    rafales(x, c, z, t + tSortie, ventHoriz, ventRafale);
    let wa = ventMoyen.a + ventRafale.a,
      wc = ventMoyen.c + ventRafale.c;
    // Le para remonte le vent (au plus 2,35 m/s) après 7 s.
    if (params.contre && t > 7 && ventHoriz > 0.1) {
      const k = Math.min(2.35, ventHoriz) / ventHoriz;
      wa -= ventMoyen.a * k;
      wc -= ventMoyen.c * k;
    }
    if (tOuverture) {
      wa += derive.a;
      wc += derive.c;
    }
    // Pas semi-implicite sur la traînée (masse ajoutée de l'air entraîné).
    const rho = rhoRef * (1 - 96e-6 * z),
      ra = vx - wa,
      rc = vc - wc,
      vRel = Math.sqrt(ra * ra + rc * rc + vz * vz),
      mTotale = m + rho * VOLUME_AIR_ENTRAINE * gonflage * gonflage * gonflage,
      amort = 1 / (1 + ((rho * cx * vRel) / (2 * mTotale)) * pas);
    vx = wa + ra * amort;
    vc = wc + rc * amort;
    vz = (vz - ((9.81 * m) / mTotale) * pas) * amort;
    const hAvant = hauteur;
    x += vx * pas;
    c += vc * pas;
    z += vz * pas;
    t += pas;
    const hApres = z - zSol;
    if (hApres <= 0 || t > 600) {
      // Interpolation de l'instant du contact.
      const f = Math.max(0, Math.min(1, hAvant / Math.max(1e-6, hAvant - hApres)));
      x -= vx * pas * (1 - f);
      c -= vc * pas * (1 - f);
      t -= pas * (1 - f);
      const zContact = sol ? sol(x, c) : 0;
      if (enregistrement) enregistrement.push(x, zContact, c);
      return { x, c, z: zContact, t, vx, vc, vh: vz, ouv: tOuverture, hO: hOuverture, xO: x0 };
    }
  }
}

/**
 * Point de largage calculé par l'équipage : para nominal, vent connu, sans rafale (Yp d'origine).
 * @param {object} params réglages
 * @param {number} graine (sans effet : l'original créait un générateur inutilisé)
 * @param {*} [sol] inutilisé (le para nominal tombe sur un sol plat)
 * @returns {{V: number, np: number, Ls: number, nom: object, xV: number, cAx: number}}
 *   V vitesse avion (m/s), np paras par porte, Ls longueur du stick, nom trajectoire nominale,
 *   xV abscisse du feu vert, cAx décalage latéral de l'axe
 */
export function calculEquipage(params, graine, sol) {
  const V = params.vit * NOEUD,
    sansDerive = { a: 0, c: 0 },
    sansRafale = (x, c, h, t, v, sortie) => {
      sortie.a = sortie.c = 0;
    },
    np = Math.ceil(params.paras / params.portes),
    Ls =
      (np - 1) * params.inter * V +
      (params.portes == 2 && params.paras % 2 == 0 ? (params.inter * V) / 2 : 0),
    // Vent pris en compte selon la compensation choisie.
    p = params.comp == "non" ? { ...params, ventSol: 0, ventHaut: 0, couche: false } : params,
    nom = trajectoireSaut(
      { ...p, contre: false },
      profilVent(p, params.comp == "tout" ? "" : "mesure"),
      sansRafale,
      0,
      0,
      0,
      params.masse,
      0,
      sansDerive,
      0.05,
      null,
      null,
    ),
    // Point visé pour le premier para.
    xVise = params.vise == "centre" ? -Ls / 2 : -params.zL / 2 + params.marge,
    xV = xVise - nom.x - params.delai * V + params.errT * V;
  return { V, np, Ls, nom, xV, cAx: -nom.c + params.errC };
}

/**
 * Simule tous les sauts de la colonne, ordre des tirages conservé (dE d'origine).
 * @param {object} params réglages
 * @param {number} graine
 * @param {boolean} enregistrer pas fin (0,05 s) et enregistrement de la trajectoire (rec)
 * @param {((x: number, c: number) => number) | null} sol hauteur du terrain
 * @returns {{J: object[], V: number, np: number, Ls: number, nom: object, xV: number, cAx: number}}
 */
export function simulerLargage(params, graine, enregistrer, sol) {
  const alea = creerAleatoire(graine),
    equipage = calculEquipage(params, graine, sol),
    { V, xV, cAx } = equipage,
    vent = profilVent(params),
    rafales = champRafales(params, alea),
    pas = enregistrer ? 0.05 : 0.1,
    J = [];
  for (let k = 0; k < params.avions; k++)
    for (let i = 0; i < params.paras; i++) {
      const porte = params.portes == 2 ? i % 2 : 0,
        rang = Math.floor(i / params.portes),
        cote = porte ? 1 : -1,
        te =
          k * params.espac +
          params.delai +
          Math.max(0, rang * params.inter + (porte ? params.inter / 2 : 0) + tirageNormal(alea) * 0.12 * params.inter),
        masse = Math.max(80, params.masse + (((tirageNormal(alea) * 50) / 3) * params.masse) / 150),
        derive = { a: tirageNormal(alea) * 0.5, c: tirageNormal(alea) * 0.5 },
        rec = enregistrer ? [] : null,
        u1 = alea(),
        u2 = alea(),
        u3 = alea(),
        s = trajectoireSaut(
          params,
          vent,
          rafales,
          xV + (te - k * params.espac) * V,
          cAx + cote * 2.9,
          cote * 1,
          masse,
          te,
          derive,
          pas,
          sol,
          rec,
        );
      J.push({
        k,
        i,
        d: porte,
        te,
        x: s.x,
        c: s.c,
        z: s.z,
        tl: te + s.t,
        to: te + s.ouv,
        vz: -s.vh,
        vs: Math.hypot(s.vx, s.vc),
        hO: s.hO,
        rec: rec && Float32Array.from(rec),
        u1,
        u2,
        u3,
        ok: Math.abs(s.x) <= params.zL / 2 && Math.abs(s.c) <= params.zW / 2,
      });
    }
  return { J, ...equipage };
}
