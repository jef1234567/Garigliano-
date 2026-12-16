// Bilan du largage (#d) : verdict, alertes, chiffres, points de poser, montée en
// puissance au sol, explications et vérification du modèle, copie du bilan.

import { etat, ecouter } from "../etat.js";
import { $, nombreBrut, duree, preparerCanvas } from "./outils.js";

// Contenu fixe de #d [rp.innerHTML]
const GABARIT_BILAN = `<div id="vd"></div><div id="al"></div><dl id="dl"></dl><h2>Points de poser</h2><canvas id="pl"></canvas><div class="lg"><span><i style="background:var(--ok)"></i>dans la ZMT</span><span><i style="background:var(--ko)"></i>hors ZMT</span><span><i style="background:var(--a)"></i>regroupement</span></div><h2>Montée en puissance au sol</h2><canvas id="gr"></canvas><div class="lg"><span><i style="background:var(--b)"></i>posés</span><span><i style="background:var(--a)"></i>regroupés</span></div><p style="margin:14px 0 0"><button class="bt" id="cop">Copier le bilan</button></p>
<details><summary>Comment c'est calculé</summary><div class="in"><p id="fo"></p><ul><li>Trajectoire calculée pas à pas : chute, sangle tendue à 0,7 s, extraction jusqu'à 1,4 s, gonflage, descente stabilisée, délestage de la gaine. L'air entraîné par la voile et la densité de l'air selon l'altitude sont pris en compte.</li><li>Voile EPC de 115 m² : 5,3 m/s à 130 kg et 5,9 m/s à 165 kg (BEA-É). La fiche du fabricant (Safran) annonce 4 m/s à 80 kg et 5,2 m/s à 165 kg : l'écart n'est pas résolu, le modèle garde les valeurs du BEA-É, mesurées en service. La surface de 115 m² n'a pas été retrouvée en source ouverte. Durées d'extraction et dispersion des masses : article EADS-CASA sur l'A400M.</li><li>Les rafales sont communes aux paras voisins : deux paras proches reçoivent presque le même vent.</li><li>Longueur nécessaire : 99 % des posers sur au moins 8 tirages, arrondie aux 50 m supérieurs.</li><li><b>Hypothèses à valider par un expert</b> : délai après le feu vert, irrégularité des sorties (12 %), dérive propre de chaque para (0,5 m/s), loi de gonflage, gaine de 25 kg, mise en ordre à ±30 %, détours de 15 %, marche 30 % plus lente hors zone, 15 min de plus pour un para branché.</li><li>Non simulés : sillage de l'avion, collisions, incidents de voile, obstacles autres que les bois, blessés.</li></ul></div></details>
<details><summary>Vérification du modèle</summary><div class="in"><p>Comparaison avec un largage réel de 22 paras depuis un A400M à Ger-Azet (436 m, 119 kt, 130 kg), reconstitué par la DGA et publié par le BEA-É (A-2024-22-A), et avec la formule américaine D = KAV.</p><table><tr><th></th><th>Publié</th><th>Modèle</th></tr><tr><td>Déport latéral de l'équipage</td><td>28 m</td><td>28 m</td></tr><tr><td>Para le plus dérivé</td><td>400 m</td><td>393 m</td></tr><tr><td>Longueur du poser</td><td>850 m</td><td>734 m</td></tr><tr><td>Largeur du poser</td><td>200 m</td><td>167 m</td></tr><tr><td>Dérive, 400 m et 5 m/s</td><td>350 m</td><td>355 m</td></tr><tr><td>Anticipation avant l'entrée</td><td>134 m</td><td>59 m</td></tr></table><p style="margin-top:8px">Dérive bien reproduite. La distance le long de l'axe est sous-estimée d'environ 75 m par rapport au logiciel de l'équipage, dont les hypothèses ne sont pas publiées. Ce seul cas ne vaut pas validation.</p></div></details>`;

/**
 * Lignes [libellé, valeur] du bilan [Fp].
 * @returns {[string, string|number][]}
 */
export function chiffresBilan() {
  const r = etat.res;
  return [
    ["Posés dans la ZMT", `${r.nOk} sur ${r.N}`],
    ["Posés dans les arbres", r.nArb],
    ["ZMT nécessaire", `${nombreBrut(r.need)} × ${nombreBrut(r.needW)} m`],
    ["Capacité par passage", r.maxN || "aucun"],
    ["Dernier para sorti", duree(r.tOut)],
    ["Dernier para au sol", duree(r.tLand)],
    ["Moitié regroupée", nombreBrut(r.t50 / 60) + " min"],
    ["80 % regroupés", nombreBrut(r.t80 / 60) + " min"],
    ["Tous regroupés", nombreBrut(r.t100 / 60) + " min"],
    ["Vitesse à l'impact", nombreBrut(r.vImp, 1) + " m/s"],
    ["Voile ouverte à", nombreBrut(r.hO) + " m"],
    ["Passages à moins de 10 m", r.pres],
  ];
}

/**
 * Verdict selon les posés hors ZMT et la capacité de la zone [Kp].
 * @returns {[string, string, string]} classe (ok, ko), phrase, conseil
 */
export function verdict() {
  const r = etat.res,
    hors = r.N - r.nOk,
    phrase = `${hors} para${hors > 1 ? "s tombent" : " tombe"} hors de la ZMT.`;
  if (!hors)
    return [
      "ok",
      "Tout le monde tombe dans la ZMT.",
      r.maxN > etat.reglages.paras ? `Elle peut recevoir jusqu'à ${r.maxN} paras par avion et par passage.` : "",
    ];
  if (!r.maxN) return ["ko", phrase, "La zone est trop courte pour ce largage, même pour quelques paras."];
  return r.pass > 1
    ? [
        "ko",
        phrase,
        `Elle est trop courte : largue au plus ${r.maxN} paras par passage, donc ${r.pass} passages par avion.`,
      ]
    : ["ko", phrase, "La zone est assez longue : c'est le point de largage ou le vent qui est en cause."];
}

/** Met à jour le verdict, les alertes, les chiffres, l'explication et les deux canevas [Wy]. */
export function afficherBilan() {
  const r = etat.res,
    R = etat.reglages;
  if (!r) return;
  const v = verdict();
  $("#vd").innerHTML = `<p class="ver ${v[0]}">${v[1]}</p><p class="h">${v[2]}</p>`;
  const alertes = [],
    lim = r.lim,
    ventRafales = R.ventSol * (1 + R.rafale / 100);
  if (lim.h) alertes.push(`Hauteur hors du tableau EPC pour le niveau ${R.niveau} : ${lim.min} à 600 m.`);
  else if (lim.n) alertes.push(`Saut de nuit non prévu au niveau ${R.niveau} à cette hauteur.`);
  else if (ventRafales > lim.v)
    alertes.push(
      `Vent sol avec rafales de ${nombreBrut(ventRafales, 1)} m/s : la limite du niveau ${R.niveau} est de ${lim.v} m/s ${R.nuit ? "de nuit" : "de jour"}.`,
    );
  if (R.couche && R.comp != "tout")
    alertes.push(
      "L'équipage ne connaît pas la couche intermédiaire : il corrige avec le vent au sol et celui mesuré par l'avion.",
    );
  if (R.avions > 1 && R.espac < 30)
    alertes.push("Écart entre avions très court : l'outil ne simule ni le sillage ni le risque de collision.");
  $("#al").innerHTML = alertes.map((a) => `<p class="al">${a}</p>`).join("");
  $("#dl").innerHTML = chiffresBilan()
    .map((l) => `<dt>${l[0]}</dt><dd>${l[1]}</dd>`)
    .join("");
  $("#fo").innerHTML =
    `Longueur théorique du poser : (${r.np} − 1) × ${nombreBrut(R.inter, 1)} s × ${nombreBrut(r.V, 1)} m/s = <b>${nombreBrut((r.np - 1) * R.inter * r.V)} m</b>. Un para parcourt ${nombreBrut(Math.hypot(r.nom.x, r.nom.c))} m entre la sortie et le sol, en ${nombreBrut(r.nom.t)} s d'après le calcul de l'équipage.`;
  dessinerPosers();
  dessinerMontee();
}

/** Canevas #pl : ZMT, axe de l'équipage, feu vert, points de poser, regroupement [cc]. */
export function dessinerPosers() {
  const r = etat.res,
    R = etat.reglages;
  if (!r) return;
  const [ctx, l, h] = preparerCanvas($("#pl"), 190, 290);
  let demiL = R.zL / 2,
    demiW = R.zW / 2;
  for (const s of r.J) {
    demiL = Math.max(demiL, Math.abs(s.x));
    demiW = Math.max(demiW, Math.abs(s.c));
  }
  demiL = Math.max(demiL, Math.abs(r.R.x));
  demiW = Math.max(demiW, Math.abs(r.R.c));
  demiL = Math.max(demiL, Math.min(R.zL, Math.abs(r.xV)));
  const ex = (l / 2 - 10) / demiL,
    ey = Math.min((h / 2 - 26) / demiW, ex * 3),
    X = (x) => l / 2 + x * ex,
    Y = (c) => h / 2 + c * ey;
  ctx.fillStyle = "#3d4d35";
  ctx.fillRect(X(-R.zL / 2), Y(-R.zW / 2), R.zL * ex, R.zW * ey);
  ctx.strokeStyle = "#a9bb8a";
  ctx.strokeRect(X(-R.zL / 2), Y(-R.zW / 2), R.zL * ex, R.zW * ey);
  ctx.strokeStyle = "#8fa0a0";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(6, Y(r.cAx));
  ctx.lineTo(l - 6, Y(r.cAx));
  ctx.stroke();
  ctx.setLineDash([]);
  const xFeu = X(r.xV);
  ctx.fillStyle = "#d5dedc";
  ctx.fillText("Avion →", 6, 14);
  ctx.textAlign = "right";
  ctx.fillText(`largeur étirée ×${nombreBrut(ey / ex, 1)}`, l - 6, 14);
  ctx.textAlign = "center";
  if (xFeu > 0) {
    ctx.fillStyle = getComputedStyle($("#d")).getPropertyValue("--ok");
    ctx.fillRect(xFeu - 1, Y(r.cAx) - 9, 2, 18);
    ctx.fillText("feu vert", Math.max(28, xFeu), Y(r.cAx) - 13);
  }
  ctx.textAlign = "left";
  for (const s of r.J) {
    ctx.fillStyle = s.ok ? "#63c796" : "#f0a13a";
    ctx.beginPath();
    ctx.arc(X(s.x), Y(s.c), 2.1, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = "#d8486b";
  ctx.strokeStyle = "#fff";
  ctx.beginPath();
  ctx.arc(X(r.R.x), Y(r.R.c), 5.5, 0, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#a3b1b1";
  ctx.textAlign = "center";
  ctx.fillText(nombreBrut(R.zL) + " m", l / 2, h - 6);
}

/** Canevas #gr : posés et regroupés dans le temps, curseur du temps courant [hU]. */
export function dessinerMontee() {
  const r = etat.res;
  if (!r) return;
  const [ctx, l, h] = preparerCanvas($("#gr"), 150, 290),
    gauche = 30,
    bas = 22,
    tMax = r.t100 * 1.03,
    X = (t) => gauche + ((l - gauche - 10) * Math.max(0, t)) / tMax,
    Y = (n) => h - bas - ((h - bas - 12) * n) / r.N;
  ctx.strokeStyle = "#33444a";
  ctx.fillStyle = "#a3b1b1";
  ctx.textAlign = "right";
  for (const f of [0, 0.5, 1]) {
    ctx.beginPath();
    ctx.moveTo(gauche, Y(f * r.N));
    ctx.lineTo(l - 10, Y(f * r.N));
    ctx.stroke();
    ctx.fillText(Math.round(f * r.N), gauche - 5, Y(f * r.N) + 4);
  }
  ctx.textAlign = "center";
  const pas = [2, 5, 10, 15, 20, 30, 60].find((m) => tMax / 60 / m <= 6) || 120;
  for (let m = 0; m * 60 < tMax; m += pas) ctx.fillText(m + (m ? "" : " min"), Math.max(X(m * 60), gauche + 8), h - 6);
  for (const [temps, couleur] of [
    [r.tl, "#7fb6d9"],
    [r.tr, "#d8486b"],
  ]) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    temps.forEach((t, i) => {
      ctx.lineTo(X(t), Y(i));
      ctx.lineTo(X(t), Y(i + 1));
    });
    ctx.lineTo(X(tMax), Y(r.N));
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  const t = etat.t;
  if (t > 0) {
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(X(Math.min(t, tMax)), 8);
    ctx.lineTo(X(Math.min(t, tMax)), h - bas);
    ctx.stroke();
  }
}

// Copie le bilan texte dans le presse-papiers [#cop.onclick]
async function copierBilan(e) {
  const R = etat.reglages;
  if (!etat.res) return;
  const texte =
    `Simulation de largage A400M (pédagogique)
${R.avions} avion(s), ${R.paras} paras par avion, ${R.portes} porte(s), intervalle ${nombreBrut(R.inter, 1)} s, ${R.vit} kt, ${R.haut} m
Zone : ${etat.zone ? etat.zone.nom : "école, fictive"}. Vent sol du ${R.ventDir}° à ${nombreBrut(R.ventSol, 1)} m/s, à ${R.haut} m du ${R.ventDirH}° à ${nombreBrut(R.ventHaut, 1)} m/s${R.couche ? `, couche du ${R.cDir}° à ${nombreBrut(R.cVit, 1)} m/s entre ${R.cBas} et ${R.cHaut} m` : ""}. Axe ${R.axe}°. ZMT ${R.zL} × ${R.zW} m

` +
    verdict().slice(1).join(" ") +
    "\n" +
    chiffresBilan()
      .map((l) => l.join(" : "))
      .join("\n");
  let copie = false;
  try {
    await navigator.clipboard.writeText(texte);
    copie = true;
  } catch {
    const zone = document.createElement("textarea");
    zone.value = texte;
    document.body.append(zone);
    zone.select();
    try {
      copie = document.execCommand("copy");
    } catch {}
    zone.remove();
  }
  e.target.textContent = copie ? "Bilan copié" : "Copie impossible ici";
  setTimeout(() => (e.target.textContent = "Copier le bilan"), 1800);
}

/** Remplit #d et branche « Copier le bilan » et le redessin périodique de la courbe [rp]. */
export function construireBilan() {
  $("#d").innerHTML = GABARIT_BILAN;
  $("#cop").onclick = copierBilan;
  ecouter("tempsLent", () => $("#gr").clientWidth && dessinerMontee());
}
