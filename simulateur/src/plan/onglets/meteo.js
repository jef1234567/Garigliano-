// Onglet Météo : prévision Open-Meteo pour la zone et l'heure H, application aux
// réglages de vent (puis correction manuelle dans les réglages intégrés).
// Repris de la partie « météo locale » d'ext.js.

import { etat } from "../../etat.js";
import { $, echapper, nombre, dateCourte } from "../../ui/outils.js";
import { changerReglage } from "../../ui/reglages.js";
import { CLE_METEO, ecrireJSON } from "../persistance.js";
import { coordonnees, heureH, zoneReelle } from "../plan.js";

// Niveaux de pression interrogés (hPa) [LV]
const NIVEAUX_PRESSION = [1000, 975, 950, 925, 900, 850];

// Message de l'onglet [mmsg]
let messageMeteo = "";

// Direction (venant du, degrés) et force → composantes [u, v] [uv]
const composantes = (d, v) => {
  const a = (d * Math.PI) / 180;
  return [-v * Math.sin(a), -v * Math.cos(a)];
};

// Composantes [u, v] → [direction, force] [dv]
const directionForce = (u, w) => [((Math.atan2(-u, -w) * 180) / Math.PI + 360) % 360, Math.hypot(u, w)];

// Vent interpolé à la hauteur h dans un profil trié [interp]
function interpolerProfil(profil, h) {
  const p = profil;
  if (h <= p[0].h) return [p[0].d, p[0].v];
  for (let i = 1; i < p.length; i++)
    if (h <= p[i].h) {
      const a = p[i - 1],
        b = p[i],
        t = (h - a.h) / (b.h - a.h),
        A = composantes(a.d, a.v),
        B = composantes(b.d, b.v);
      return directionForce(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t);
    }
  const z = p[p.length - 1];
  return [z.d, z.v];
}

/** Interroge Open-Meteo pour la zone et l'heure H, enregistre la prévision puis l'applique [recuperer]. */
export async function recupererPrevision() {
  const H = heureH();
  if (!H) {
    messageMeteo = "Heure H inconnue : règle d'abord l'onglet Horaire.";
    return rafraichirMeteo();
  }
  const [la, lo] = coordonnees(),
    heure = new Date(Math.round(+H / 36e5) * 36e5),
    jour = heure.toISOString().slice(0, 10),
    cle = heure.toISOString().slice(0, 13) + ":00";
  const variables = [
    "wind_speed_10m",
    "wind_direction_10m",
    "wind_gusts_10m",
    "wind_speed_80m",
    "wind_direction_80m",
    "wind_speed_120m",
    "wind_direction_120m",
    "wind_speed_180m",
    "wind_direction_180m",
    "temperature_2m",
    "visibility",
    "cloud_cover_low",
    "precipitation",
    ...NIVEAUX_PRESSION.flatMap((p) => [`wind_speed_${p}hPa`, `wind_direction_${p}hPa`, `geopotential_height_${p}hPa`]),
  ];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${la.toFixed(4)}&longitude=${lo.toFixed(4)}&hourly=${variables.join(",")}&wind_speed_unit=ms&timezone=GMT&start_date=${jour}&end_date=${jour}`;
  messageMeteo = "Récupération en cours…";
  rafraichirMeteo();
  try {
    const r = await fetch(url),
      j = await r.json();
    if (j.error || !r.ok) throw new Error(j.reason || "réponse " + r.status);
    const hh = j.hourly,
      k = hh.time.indexOf(cle);
    if (k < 0) throw new Error("heure absente de la prévision");
    const q = (n) => hh[n]?.[k],
      el = j.elevation || 0,
      profil = [];
    for (const h of [10, 80, 120, 180])
      q(`wind_speed_${h}m`) != null && profil.push({ h, d: q(`wind_direction_${h}m`), v: q(`wind_speed_${h}m`) });
    for (const p of NIVEAUX_PRESSION) {
      const z = q(`geopotential_height_${p}hPa`),
        s = q(`wind_speed_${p}hPa`);
      if (z != null && s != null && z - el > 200)
        profil.push({ h: Math.round(z - el), d: q(`wind_direction_${p}hPa`), v: s, p });
    }
    profil.sort((a, b) => a.h - b.h);
    if (!profil.length) throw new Error("pas de vent dans la réponse");
    etat.meteo = {
      la,
      lo,
      H: +heure,
      lu: Date.now(),
      el,
      prof: profil,
      raf: q("wind_gusts_10m"),
      temp: q("temperature_2m"),
      vis: q("visibility"),
      nb: q("cloud_cover_low"),
      pr: q("precipitation"),
      app: null,
    };
    localStorage.setItem(CLE_METEO, JSON.stringify(etat.meteo));
    messageMeteo = "";
    appliquerPrevision();
  } catch (e) {
    messageMeteo =
      (e instanceof TypeError ? "Pas de connexion à Open-Meteo" : "Prévision indisponible : " + e.message) +
      ". Saisis le vent à la main ci-dessous.";
    rafraichirMeteo();
  }
}

// Réglages de vent déduits de la prévision : arrondis, couche détectée à 3 m/s d'écart [valeurs]
function valeursReglages() {
  const M = etat.meteo,
    h = etat.reglages.haut,
    p = M.prof,
    s = p[0],
    [dH, vH] = interpolerProfil(p, h),
    r10 = (x) => (Math.round(x / 10) * 10) % 360,
    r5 = (x) => Math.round(x * 2) / 2;
  const o = {
    ventDir: r10(s.d),
    ventSol: Math.min(14, r5(s.v)),
    ventDirH: r10(dH),
    ventHaut: Math.min(20, r5(vH)),
    rafale: Math.max(0, Math.min(40, Math.round((M.raf && s.v > 0.5 ? (M.raf / s.v - 1) * 100 : 0) / 5) * 5)),
    couche: false,
  };
  // Couche : niveau intermédiaire qui s'écarte de plus de 3 m/s du vent interpolé entre sol et hauteur de largage
  let meilleur = null;
  const S = composantes(s.d, s.v),
    T = composantes(dH, vH);
  for (const l of p) {
    if (l.h <= s.h + 10 || l.h >= h - 20) continue;
    const t = (l.h - s.h) / (h - s.h),
      L = composantes(l.d, l.v),
      e = Math.hypot(L[0] - (S[0] + (T[0] - S[0]) * t), L[1] - (S[1] + (T[1] - S[1]) * t));
    if (e >= 3 && (!meilleur || e > meilleur.e)) meilleur = { ...l, e };
  }
  if (meilleur)
    Object.assign(o, {
      couche: true,
      cBas: Math.max(20, Math.round((meilleur.h - 60) / 10) * 10),
      cHaut: Math.min(600, Math.round((meilleur.h + 60) / 10) * 10),
      cDir: r10(meilleur.d),
      cVit: Math.min(20, r5(meilleur.v)),
    });
  return o;
}

/** Applique la prévision enregistrée aux réglages, clé par clé par changerReglage (un seul calcul au final) [appliquer]. */
export function appliquerPrevision() {
  const M = etat.meteo;
  if (!M) return;
  const o = valeursReglages(),
    s0 = M.prof[0];
  M.rafBrut = M.raf && s0.v > 0.5 ? Math.round((M.raf / s0.v - 1) * 100) : 0;
  for (const k in o) changerReglage(k, o[k]);
  M.app = o;
  ecrireJSON(CLE_METEO, M);
  rafraichirMeteo();
}

// Libellés des corrections manuelles [LAB]
const LIBELLES = {
  ventDir: ["Vent sol, venant du", (v) => v + "°"],
  ventSol: ["Force au sol", (v) => nombre(v, 1) + " m/s"],
  ventDirH: ["Vent à la hauteur, venant du", (v) => v + "°"],
  ventHaut: ["Force à la hauteur", (v) => nombre(v, 1) + " m/s"],
  rafale: ["Rafales", (v) => "±" + v + " %"],
  couche: ["Couche intermédiaire", (v) => (v ? "oui" : "non")],
  cBas: ["Bas de la couche", (v) => v + " m"],
  cHaut: ["Haut de la couche", (v) => v + " m"],
  cDir: ["Couche, venant du", (v) => v + "°"],
  cVit: ["Force dans la couche", (v) => nombre(v, 1) + " m/s"],
};

// Contenu de #mto
function contenu() {
  const H = heureH(),
    [la, lo] = coordonnees(),
    R = etat.reglages,
    M = etat.meteo;
  let h = `<h3>Météo locale <small>zone de saut, à l'heure H</small></h3><p class="h f">Lieu : ${nombre(la, 3)}, ${nombre(lo, 3)}${zoneReelle() ? "" : " (terrain école, région de Toulouse)"}. ${H ? "Heure H : " + dateCourte(H) + "." : "Heure H inconnue."}</p>
  <div class="row"><button class="bt" id="mtget">${M ? "Mettre à jour la prévision" : "Récupérer la prévision"}</button>${M ? `<button class="bt" id="mtapp">Réappliquer la prévision</button>` : ""}</div>`;
  if (messageMeteo) h += `<p class="al">${echapper(messageMeteo)}</p>`;
  if (M) {
    const perimee = Math.abs(M.la - la) > 0.01 || Math.abs(M.lo - lo) > 0.01 || !H || Math.abs(M.H - H) > 90 * 6e4;
    h +=
      (perimee
        ? `<p class="al">Cette prévision vaut pour une autre zone ou une autre heure : mets-la à jour.</p>`
        : "") +
      `<table><tr><th>Hauteur sol</th><th>Venant du</th><th>Force</th></tr>${M.prof.map((l) => `<tr><td>${nombre(l.h)} m${l.p ? ` (${l.p} hPa)` : ""}</td><td>${Math.round(l.d)}°</td><td>${nombre(l.v, 1)} m/s</td></tr>`).join("")}</table>
    <p class="h">Rafales au sol ${nombre(M.raf, 1)} m/s · ${nombre(M.temp)} °C · visibilité ${M.vis != null ? nombre(M.vis / 1000, 1) + " km" : "–"} · nuages bas ${nombre(M.nb)} % · pluie ${nombre(M.pr, 1)} mm/h. Prévision Open-Meteo pour le ${dateCourte(new Date(M.H))}, chargée le ${dateCourte(new Date(M.lu))}.</p>`;
    if (M.rafBrut > 40)
      h += `<p class="al">Rafales prévues à ±${M.rafBrut} % du vent moyen : l'outil ne simule pas au-delà de ±40 %, la valeur est plafonnée.</p>`;
    if (M.app) {
      const corriges = Object.keys(M.app).filter(
        (k) => (k[0] != "c" || R.couche || k == "couche") && R[k] !== M.app[k],
      );
      h += corriges.length
        ? `<h3>Corrigé à la main</h3><table>${corriges.map((k) => `<tr><td>${LIBELLES[k][0]}</td><td><s>${LIBELLES[k][1](M.app[k])}</s> → <b>${LIBELLES[k][1](R[k])}</b></td></tr>`).join("")}</table>`
        : `<p class="h">Valeurs de la prévision appliquées, sans correction.</p>`;
    }
  }
  h += `<h3>Dernière annonce du chef largueur</h3><p class="h f">Avant chaque largage, le chef largueur annonce le vent au sol : saisis ici cette annonce et les dernières observations (station, ballon, équipage). Elles remplacent la prévision.</p>`;
  return h;
}

/** Redessine #mto [renderMeteo]. */
export function rafraichirMeteo() {
  const c = $("#mto");
  if (c) c.innerHTML = contenu();
}

/** Redessine la météo quand les réglages de vent changent dans #g, si l'onglet Météo est affiché. */
export function brancherMeteo() {
  const g = $("#g"),
    pp = $("#pp");
  let minuterie = null;
  g.addEventListener("input", () => {
    if (pp.dataset.gt == "meteo") {
      clearTimeout(minuterie);
      minuterie = setTimeout(rafraichirMeteo, 200);
    }
  });
  g.addEventListener("click", () => {
    if (pp.dataset.gt == "meteo") setTimeout(rafraichirMeteo, 120);
  });
}

/** Onglet Météo. */
export const onglet = {
  id: "meteo",
  titre: "Météo",
  besoinCalcul: false,

  rendu() {
    return `<div id="mto">${contenu()}</div>`;
  },

  clic(b) {
    if (b.id == "mtget") recupererPrevision();
    else if (b.id == "mtapp") appliquerPrevision();
    else return false;
    return true;
  },
};
