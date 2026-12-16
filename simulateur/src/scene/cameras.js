// Caméras : boutons de mode, points visés, décalages, transitions,
// caméra automatique et regard « yeux du para » (Xy, lU, yp, Mp, Oe, AM d'origine).
import * as THREE from "three";
import { etat } from "../etat.js";
import { avionCourant, positionAvion, positionPara } from "./animation.js";

/** Boutons de caméra : [mode, libellé] (Xy d'origine). */
export const MODES_CAMERA = [
  ["auto", "Automatique"],
  ["avion", "Avion"],
  ["porte", "Porte"],
  ["para", "Para"],
  ["zone", "ZMT"],
  ["yeux", "Yeux du para"],
  ["sol", "Au sol"],
];

/**
 * Nouveau vecteur Three.js (Dt d'origine).
 * @returns {THREE.Vector3}
 */
export const vec = (x, y, z) => new THREE.Vector3(x, y, z);

// Vecteur de travail de cibleCamera [Mt].
const cible = vec(0, 0, 0);

/** Crée les boutons de #cam (et « Para suivant » #sui) et leur gestionnaire. */
export function construireBoutonsCamera() {
  const cam = document.querySelector("#cam");
  cam.innerHTML =
    MODES_CAMERA.map(([mode, libelle]) => `<button data-c="${mode}">${libelle}</button>`).join("") +
    '<button id="sui" hidden>Para suivant</button>';
  cam.onclick = (e) => {
    const bouton = e.target.closest("button");
    if (!bouton) return;
    if (bouton.id == "sui") {
      if (!etat.res) return;
      etat.paraSuivi = (etat.paraSuivi + 1) % etat.res.N;
      choisirCamera(etat.camMode, etat.camMode == "para");
      return;
    }
    if (bouton.dataset.c == "auto") {
      etat.camAuto = true;
      etat.camMode = null;
    } else {
      etat.camAuto = false;
      choisirCamera(bouton.dataset.c, true);
    }
    majBoutonsCamera();
  };
}

/** Met à jour aria-pressed des boutons de caméra et la visibilité de « Para suivant » (lU). */
export function majBoutonsCamera() {
  document
    .querySelectorAll("#cam [data-c]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", etat.camAuto ? b.dataset.c == "auto" : b.dataset.c == etat.camMode),
    );
  const suivant = document.querySelector("#sui");
  if (suivant) suivant.hidden = etat.camAuto || (etat.camMode != "para" && etat.camMode != "yeux");
}

/**
 * Point visé par un mode de caméra (yp d'origine). Renvoie un vecteur de travail partagé.
 * @param {string} mode
 * @returns {THREE.Vector3}
 */
export function cibleCamera(mode) {
  const { res, reglages, terrain, t } = etat;
  if (mode == "avion") return cible.set(positionAvion(avionCourant()) - 4, reglages.haut, res.cAx);
  if (mode == "porte") return cible.set(positionAvion(avionCourant()) - 1.5, reglages.haut - 0.4, res.cAx - 3.2);
  if (mode == "yeux") {
    const i = etat.paraSuivi % res.N;
    const saut = res.J[i];
    positionPara(saut, i, cible);
    if (t < saut.te) {
      // Dans l'avion, à la porte : la file avance vers la porte.
      cible.z += saut.d ? 1.15 : -1.15;
      cible.y += 0.5;
      cible.x += -0.18 + Math.min(9, (saut.te - t) * 1.05);
    } else if (t < saut.tl) cible.y = Math.max(saut.z + 1.65, cible.y + 0.5);
    else cible.y += 1.65 + (saut.arb && t < saut.tm ? 9 : 0);
    return cible;
  }
  if (mode == "para") {
    const i = etat.paraSuivi % res.N;
    const saut = res.J[i];
    positionPara(saut, i, cible);
    cible.y += t < saut.tl && t > saut.te ? 3 : 1;
    return cible;
  }
  if (mode == "zone") return cible.set(0, terrain.ter(0, 0), 0);
  // « sol » : observateur posté dans la ZMT.
  return cible.set(
    -reglages.zL * 0.18,
    terrain.ter(-reglages.zL * 0.18, reglages.zW * 0.2) + 1.7,
    reglages.zW * 0.2,
  );
}

/**
 * Décalage caméra / cible d'un mode, plus grand en portrait (Mp d'origine).
 * @param {string} mode
 * @returns {THREE.Vector3}
 */
export function decalageCamera(mode) {
  const portrait = etat.scene.camera.aspect < 1;
  const { reglages, res } = etat;
  if (mode == "avion") return vec(-44, 12, -50).multiplyScalar(portrait ? 1.7 : 1);
  if (mode == "porte") return vec(-13, 1.6, -9.5).multiplyScalar(portrait ? 1.35 : 1);
  if (mode == "para") return vec(-13, 4, -17).multiplyScalar(portrait ? 1.3 : 1);
  if (mode == "zone") {
    const B = Math.max(reglages.zL, Math.min(res.Ls, reglages.zL * 1.8));
    return portrait ? vec(-B * 1, B * 0.85, reglages.zW * 0.3 + 100) : vec(-B * 0.1, B * 0.6, B * 0.8);
  }
  return vec(-1, 0, -1);
}

/**
 * Change de mode de caméra, avec ou sans transition (Oe d'origine).
 * Sans scène : ne fait que mémoriser le mode.
 * @param {string} mode
 * @param {boolean} [transition]
 */
export function choisirCamera(mode, transition) {
  const scene = etat.scene;
  etat.camMode = mode;
  if (!scene) return;
  const camera = scene.camera;
  const c = cibleCamera(mode);
  etat.camDepart =
    transition && scene.pret
      ? { p: camera.position.clone().sub(c), q: scene.controles.target.clone().sub(c) }
      : null;
  etat.camTransition = etat.camDepart ? 0 : 1;
  scene.precedent = c.clone();
  scene.controles.enabled = mode != "sol" && mode != "yeux";
  if (mode == "yeux") {
    etat.regardLacet = 0;
    etat.regardTangage = 0;
  }
  scene.controles.maxDistance = mode == "zone" ? 9e3 : mode == "para" ? 400 : 900;
  if (!etat.camDepart) {
    camera.position.copy(c).add(decalageCamera(mode));
    scene.controles.target.copy(c);
  }
  scene.pret = true;
  majBoutonsCamera();
}

/**
 * Mode choisi par la caméra automatique selon etat.t (AM d'origine).
 * @returns {string}
 */
export function cameraAutomatique() {
  const { t, res, reglages } = etat;
  return t < -3 || (reglages.avions > 1 && t > 12 && t < 0)
    ? "avion"
    : t < Math.min(7, res.tOut + 1.5)
      ? "porte"
      : t < Math.min(res.J[etat.paraSuivi % res.N].tl + 4, res.tLand)
        ? "para"
        : "zone";
}

/**
 * Branche le regard par glisser en vue « yeux du para » et la reprise en main
 * de la caméra par les commandes d'orbite (camAuto faux, transition finie).
 * @param {object} scene objet renvoyé par creerScene()
 */
export function brancherCameras(scene) {
  const canevas = scene.renderer.domElement;
  let depart = null;
  canevas.addEventListener("pointerdown", (e) => {
    if (etat.camMode == "yeux") {
      depart = [e.clientX, e.clientY, etat.regardLacet, etat.regardTangage];
      canevas.setPointerCapture(e.pointerId);
    }
  });
  canevas.addEventListener("pointermove", (e) => {
    if (depart && etat.camMode == "yeux") {
      etat.regardLacet = depart[2] - (e.clientX - depart[0]) * 0.005;
      etat.regardTangage = Math.max(-1.3, Math.min(1.5, depart[3] + (e.clientY - depart[1]) * 0.005));
    }
  });
  for (const type of ["pointerup", "pointercancel"]) canevas.addEventListener(type, () => (depart = null));
  scene.controles.addEventListener("start", () => {
    if (etat.camAuto && etat.camMode) {
      etat.camAuto = false;
      majBoutonsCamera();
    }
    etat.camTransition = 1;
  });
}
