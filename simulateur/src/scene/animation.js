// Animation : positions des avions et des paras à l'instant etat.t, mise à jour
// des instances, fumigène, caméra, ombres et rendu (Qc), boucle d'images (Dp).
import * as THREE from "three";
import { etat, emettre } from "../etat.js";
import { cameraAutomatique, choisirCamera, cibleCamera, decalageCamera } from "./cameras.js";
import { dessinerRose } from "./rose.js";
import { tournerHelices } from "./autresAvions.js";
import { majHud, definirLecture } from "../ui/chronologie.js";
import { $ } from "../ui/outils.js";

/**
 * Indice de l'avion en cours de largage (Ec d'origine).
 * @returns {number}
 */
export const avionCourant = () =>
  Math.max(0, Math.min(etat.reglages.avions - 1, Math.floor((etat.t + 12) / etat.reglages.espac)));

/**
 * Abscisse de l'avion k à l'instant etat.t (Ba d'origine).
 * @param {number} k
 * @returns {number}
 */
export const positionAvion = (k) => etat.res.xV + (etat.t - k * etat.reglages.espac) * etat.res.V;

/**
 * Position interpolée d'un saut sur sa trajectoire enregistrée (rec, pas de 0,2 s) (wU d'origine).
 * @param {object} saut élément de res.J
 * @param {{x: number, y: number, z: number}} sortie reçoit la position
 * @param {number} [t] instant (etat.t par défaut)
 * @returns {object} sortie
 */
export function positionTrajectoire(saut, sortie, t = etat.t) {
  const rec = saut.rec,
    n = rec.length / 3,
    f = Math.max(0, (t - saut.te) / 0.2),
    a = Math.min(n - 1, f | 0),
    b = Math.min(n - 1, a + 1),
    r = Math.min(1, f - a);
  sortie.x = rec[a * 3] + (rec[b * 3] - rec[a * 3]) * r;
  sortie.y = rec[a * 3 + 1] + (rec[b * 3 + 1] - rec[a * 3 + 1]) * r;
  sortie.z = rec[a * 3 + 2] + (rec[b * 3 + 2] - rec[a * 3 + 2]) * r;
  return sortie;
}

/**
 * Place du para i autour de son point de regroupement (spirale) (wp d'origine).
 * @param {number} i
 * @returns {[number, number]} [x, c]
 */
export function placeAuRegroupement(i) {
  const angle = i * 2.39996,
    rayon = 4 + 1.15 * Math.sqrt(i) * 1.1,
    R = etat.res.J[i]?.R || etat.res.R;
  return [R.x + Math.cos(angle) * rayon, R.c + Math.sin(angle) * rayon];
}

/**
 * Position du para à etat.t : dans l'avion, en l'air, au sol puis en marche vers le regroupement (nc d'origine).
 * @param {object} saut élément de res.J
 * @param {number} i indice du saut
 * @param {THREE.Vector3} sortie
 * @returns {THREE.Vector3} sortie
 */
export function positionPara(saut, i, sortie) {
  const t = etat.t;
  if (t < saut.te) return sortie.set(positionAvion(saut.k), etat.reglages.haut, etat.res.cAx);
  if (t < saut.tl) return positionTrajectoire(saut, sortie);
  const place = placeAuRegroupement(i),
    f = Math.max(0, Math.min(1, (t - saut.tm) / (saut.tr - saut.tm))),
    x = saut.x + (place[0] - saut.x) * f,
    c = saut.c + (place[1] - saut.c) * f;
  return sortie.set(x, etat.terrain.ter(x, c), c);
}

// Objets de travail (ko, bt, Qp, mo, xB, Up, ge, vt, sp, yi, ic d'origine).
const matrice = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const quaternionVrille = new THREE.Quaternion();
const HAUT = new THREE.Vector3(0, 1, 0);
const position = new THREE.Vector3(0, 0, 0);
const positionAvant = new THREE.Vector3(0, 0, 0);
const echelle = new THREE.Vector3(1, 1, 1);
const direction = new THREE.Vector3(0, 0, 0);
const euler = new THREE.Euler();
const ventSol = { a: 0, c: 0 };
const ventPara = { a: 0, c: 0 };
const regard = new THREE.Vector3(0, 0, 0);
const visee = new THREE.Vector3(0, 0, 0);

/**
 * Avance l'image d'un pas dt : avions, paras, voiles, fumigène, caméra, ombres,
 * rendu et rose (si scène et résultat), puis affichage tête haute (Qc d'origine).
 * @param {number} dt pas de temps réel, en secondes
 */
export function animer(dt) {
  const A = etat.scene;
  const res = etat.res;
  if (A && res) animerScene(A, res, dt);
  if (res) majHud();
}

/** Partie 3D de Qc. */
function animerScene(A, res, dt) {
  const t = etat.t;
  const P = etat.reglages;
  const ter = etat.terrain.ter;
  const camMode = () => etat.camMode;

  etat.ventAnim(1.5, ventSol);
  const v = Math.hypot(ventSol.a, ventSol.c),
    ventUnitaire = v > 0.05 ? { a: ventSol.a / v, c: ventSol.c / v } : { a: 0, c: 0 };

  // Avions et hélices de l'A400M.
  A.avions.forEach(({ groupe, helices }, k) => {
    const x = positionAvion(k);
    groupe.visible = k < P.avions && Math.abs(x) < 7500;
    if (!groupe.visible) return;
    groupe.position.set(x, P.haut, res.cAx);
    groupe.rotation.z = 0.045;
    groupe.rotation.x = 0.006 * Math.sin(t * 0.7 + k);
    helices.forEach(
      (h, f) => (h.rotation.z = performance.now() * 0.021 * (f % 2 ? 1 : -1) * (etat.lecture ? 1 : 0) + f),
    );
  });
  A.a400m.feu(t >= 0 && t < res.tOut + 1);

  // Remplissage des instances.
  const nombres = { sol: 0, mar: 0, voi: 0, gai: 0 };
  const ajouter = (type) => {
    matrice.compose(position, quaternion, echelle);
    A.instances[type].setMatrixAt(nombres[type]++, matrice);
  };
  // Le para dont on a les yeux n'est pas dessiné.
  const auSol = (i) => {
    if (camMode() != "yeux" || i != etat.paraSuivi % res.N) ajouter("sol");
  };
  const enMarche = (i) => {
    if (camMode() != "yeux" || i != etat.paraSuivi % res.N) ajouter("mar");
  };
  let posersVisibles = 0;
  const taillePoser =
    camMode() == "zone" ? Math.max(2.5, A.camera.position.distanceTo(A.controles.target) / 210) : 1.6;
  const fileVisible = camMode() == "yeux" || camMode() == "porte";

  res.J.forEach((s, i) => {
    if (t < s.te) {
      // File d'attente vers la porte, vue seulement de près.
      if (fileVisible && s.te - t < 14) {
        position.set(positionAvion(s.k) - 0.18 + (s.te - t) * 1.05, P.haut - 1, res.cAx + (s.d ? 1.15 : -1.15));
        quaternion.setFromAxisAngle(HAUT, Math.PI);
        echelle.set(1, 1, 1);
        enMarche(i);
      }
      return;
    }
    const dtSortie = t - s.te;
    if (t < s.tl) {
      // En l'air : orientation selon la vitesse relative au vent.
      positionTrajectoire(s, position);
      positionTrajectoire(s, positionAvant, Math.max(s.te, t - 0.2));
      direction.copy(position).sub(positionAvant).multiplyScalar(5);
      etat.ventAnim(Math.max(0.5, position.y - s.z), ventPara);
      direction.x -= ventPara.a;
      direction.z -= ventPara.c;
      if (direction.lengthSq() < 1) direction.set(0, -1, 0);
      direction.normalize().negate();
      const balancement = Math.exp(-dtSortie * 0.12) * 0.22 * Math.sin(dtSortie * 1.7 + s.u1 * 6);
      direction.x += balancement;
      direction.z += balancement * 0.6;
      direction.normalize();
      quaternion.setFromUnitVectors(HAUT, direction);
      const ouverture = Math.max(0, Math.min(1, (dtSortie - 1.2) / 2.4));
      echelle.set(1, 1, 1);
      const vrille = s.u2 * 6.28 * Math.min(1, dtSortie / 6);
      quaternionVrille.setFromAxisAngle(HAUT, dtSortie < 1.2 ? 0 : vrille);
      if (dtSortie < 1.2) {
        // Chute avant ouverture : la voile sort de la gaine.
        quaternion.identity();
        euler.set(0, 0, dtSortie * 0.5);
        quaternion.setFromEuler(euler);
        position.y -= 1.1;
        auSol(i);
        if (dtSortie > 0.35) {
          quaternion.setFromUnitVectors(HAUT, direction);
          position.y += 0.6;
          echelle.set(0.05, (dtSortie - 0.35) * 0.9, 0.05);
          ajouter("voi");
        }
      } else {
        position.addScaledVector(direction, -1.1);
        quaternion.multiply(quaternionVrille);
        auSol(i);
        const largeur = 0.07 + 0.93 * Math.pow(ouverture, 1.6);
        echelle.set(largeur, 1.12 - 0.12 * ouverture, largeur);
        ajouter("voi");
        // Gaine larguée sous le para dans les 100 derniers mètres.
        const hauteur = position.y - s.z;
        if (hauteur < 100 && P.gaine && P.masse > 105) {
          position.y = s.z + Math.max(0.5, hauteur - Math.min(5, (100 - hauteur) * 0.8));
          echelle.set(1, 1, 1);
          ajouter("gai");
        }
      }
    } else {
      // Au sol : voile qui s'affaisse et dérive sous le vent.
      const l = Math.min(1, (t - s.tl) / 3);
      echelle.set(1 - 0.1 * l, Math.max(0.02, 1 - l * 1.15), 1 - 0.35 * l);
      if (s.arb) echelle.set(0.9, 0.55, 0.9);
      position.set(
        s.x + ventUnitaire.a * 5 * l,
        s.z - 0.02 - 0.1 * l + (s.arb ? 11 : 0),
        s.c + ventUnitaire.c * 5 * l,
      );
      quaternion.setFromAxisAngle(HAUT, s.u1 * 6);
      ajouter("voi");
      echelle.set(1, 1, 1);
      positionPara(s, i, position);
      if (t > s.tm && t < s.tr) {
        const place = placeAuRegroupement(i);
        quaternion.setFromAxisAngle(HAUT, -Math.atan2(place[1] - s.c, place[0] - s.x));
        position.y += 0.05 * Math.abs(Math.sin(performance.now() * 0.008 + i));
        enMarche(i);
      } else if (t >= s.tr) {
        quaternion.setFromAxisAngle(HAUT, s.u3 * 6.28);
        enMarche(i);
      } else {
        quaternion.setFromAxisAngle(HAUT, s.u3 * 6.28);
        echelle.set(1, s.arb ? 1 : 0.8, 1);
        if (s.arb) position.y += 9;
        auSol(i);
      }
      // Pastille du point de poser.
      quaternion.identity();
      echelle.setScalar(taillePoser);
      position.set(s.x, s.z + (etat.zone ? 0.5 : 0.1), s.c);
      matrice.compose(position, quaternion, echelle);
      A.poser.setMatrixAt(i, matrice);
      posersVisibles = 1;
    }
    if (t < s.tl) {
      matrice.makeScale(0, 0, 0);
      A.poser.setMatrixAt(i, matrice);
    }
  });
  res.J.forEach((s, i) => {
    if (t < s.te) {
      matrice.makeScale(0, 0, 0);
      A.poser.setMatrixAt(i, matrice);
    }
  });
  A.poser.count = res.N;
  A.poser.visible = posersVisibles == 1;
  A.poser.instanceMatrix.needsUpdate = true;
  for (const type in nombres) {
    A.instances[type].count = nombres[type];
    A.instances[type].instanceMatrix.needsUpdate = true;
  }

  // Fumigène à l'entrée de la ZMT et drapeau dans le vent.
  const xF = -P.zL / 2 + 20,
    cF = P.zW * 0.12,
    hF = ter(xF, cF);
  A.fumees.forEach((s, k) => {
    const age = (((t * 0.5 + k * 0.41) % 14) + 14) % 14,
      d = age * 2;
    s.position.set(
      xF + ventSol.a * d + Math.sin(k * 3) * age * 0.15,
      hF + 1 + age * 1.5,
      cF + ventSol.c * d + Math.cos(k * 5) * age * 0.15,
    );
    s.scale.setScalar(2 + age * 1.5);
    s.material.opacity = 0.75 * (1 - age / 14);
  });
  A.drapeau.rotation.y = -Math.atan2(ventUnitaire.c, ventUnitaire.a) + Math.sin(t * 2) * 0.06;

  // Caméra automatique ou mode imposé.
  if (etat.camAuto) {
    const mode = cameraAutomatique();
    if (mode != etat.camMode) choisirCamera(mode, A.pret);
  } else if (!etat.camMode) choisirCamera("avion");

  const c = cibleCamera(etat.camMode),
    camera = A.camera;
  if (etat.camMode == "yeux") {
    // Regard du para suivi, avec décalage par glisser.
    const s = res.J[etat.paraSuivi % res.N],
      R = s.R || res.R,
      enVol = t >= s.te && t < s.tl,
      depuisSortie = t - s.te;
    camera.position.copy(c);
    let lacet =
      t < s.te
        ? Math.atan2(s.d ? 1.3 : -1.3, -Math.min(9, (s.te - t) * 1.05))
        : enVol && depuisSortie < 3
          ? s.d
            ? 0.5
            : -0.5
          : Math.atan2(R.c - c.z, R.x - c.x);
    let tangage = t < s.te ? -0.14 : enVol ? -0.3 : -0.06;
    if (enVol) lacet += 0.08 * Math.sin(depuisSortie * 0.6);
    lacet += etat.regardLacet;
    tangage = Math.max(-1.5, Math.min(1.5, tangage + etat.regardTangage));
    position.set(
      c.x + Math.cos(lacet) * Math.cos(tangage) * 50,
      c.y + Math.sin(tangage) * 50,
      c.z + Math.sin(lacet) * Math.cos(tangage) * 50,
    );
    if (!A.regardLisse) A.regardLisse = position.clone().sub(c);
    A.regardLisse.lerp(regard.copy(position).sub(c), Math.min(1, dt * 4));
    camera.lookAt(visee.copy(c).add(A.regardLisse));
    if (enVol && depuisSortie < 5) camera.rotateZ(0.25 * Math.sin(depuisSortie * 2.2) * Math.exp(-depuisSortie * 0.5));
    A.precedent.copy(c);
    etat.camTransition = 1;
    A.visee = null;
  } else if (etat.camMode == "sol") {
    // Observateur au sol : suit l'avion, puis les paras en l'air, puis le regroupement.
    camera.position.copy(c);
    const kAvion = avionCourant();
    let x = positionAvion(kAvion),
      y = P.haut,
      z = res.cAx;
    if (t > res.tOut * 0.5) {
      const enLAir = res.J.filter((s) => t > s.te && t < s.tl);
      if (enLAir.length) {
        x = 0;
        y = 0;
        z = 0;
        for (const s of enLAir) {
          positionTrajectoire(s, position);
          x += position.x;
          y += position.y;
          z += position.z;
        }
        x /= enLAir.length;
        y /= enLAir.length;
        z /= enLAir.length;
      } else if (t > res.tLand) {
        x = res.R.x;
        y = ter(res.R.x, res.R.c) + 3;
        z = res.R.c;
      }
    }
    position.set(x, y, z);
    if (!A.visee) A.visee = position.clone();
    A.visee.lerp(position, etat.camTransition == 1 ? Math.min(1, dt * 2.5) : 1);
    camera.lookAt(A.visee);
    etat.camTransition = 1;
    A.precedent.copy(c);
  } else {
    A.visee = null;
    if (etat.camTransition < 1) {
      // Transition lissée (smoothstep) en 1,4 s.
      etat.camTransition = Math.min(1, etat.camTransition + dt / 1.4);
      const u = etat.camTransition * etat.camTransition * (3 - 2 * etat.camTransition),
        arrivee = decalageCamera(etat.camMode);
      camera.position.copy(etat.camDepart.p).lerp(arrivee, u).add(c);
      A.controles.target
        .copy(etat.camDepart.q)
        .multiplyScalar(1 - u)
        .add(c);
    } else {
      // La caméra suit la cible.
      position.copy(c).sub(A.precedent);
      camera.position.add(position);
      A.controles.target.copy(c);
    }
    A.precedent.copy(c);
    A.controles.update();
    const plancher = ter(camera.position.x, camera.position.z) + 1.3;
    if (camera.position.y < plancher) camera.position.y = plancher;
  }
  if (etat.camMode != "yeux") A.regardLisse = null;

  // Soleil, ombres, ciel et plan proche.
  const vise = etat.camMode == "sol" || etat.camMode == "yeux" ? c : A.controles.target,
    distance = camera.position.distanceTo(vise),
    demiOmbre = Math.max(22, Math.min(etat.camMode == "zone" ? 900 : 260, distance * 1.1)),
    axe = (-P.axe * Math.PI) / 180,
    azimut = axe + Math.PI * 1.2,
    dirSoleil = new THREE.Vector3(Math.cos(azimut) * 0.62, 0.72, Math.sin(azimut) * 0.62).normalize();
  A.ciel.uniformes.s.value.copy(dirSoleil);
  A.ciel.uniformes.t.value = performance.now() * 0.001;
  A.ciel.maillage.position.copy(camera.position);
  A.soleil.target.position.copy(vise);
  A.soleil.position.copy(vise).addScaledVector(dirSoleil, 1200);
  const camOmbre = A.soleil.shadow.camera;
  if (Math.abs(camOmbre.right - demiOmbre) > demiOmbre * 0.12) {
    camOmbre.left = camOmbre.bottom = -demiOmbre;
    camOmbre.right = camOmbre.top = demiOmbre;
    camOmbre.near = 200;
    camOmbre.far = 2600;
    camOmbre.updateProjectionMatrix();
  }
  const proche = Math.max(0.3, Math.min(25, distance * 0.02));
  if (Math.abs(camera.near - proche) > proche * 0.1) {
    camera.near = proche;
    camera.updateProjectionMatrix();
  }
  A.renderer.render(A.scene3d, camera);
  dessinerRose();
}

// État de la boucle (cp, Cp, xU, lE d'origine).
let instantPrecedent = 0;
let dernierLent = 0;
let mesures = [];
let niveauAllegement = 0;
let boucleLancee = false;

/** Une image de la boucle (Dp d'origine). */
function image(instant) {
  requestAnimationFrame(image);
  const dt = Math.min(0.1, (instant - instantPrecedent) / 1e3);
  instantPrecedent = instant;
  // Hélices des maquettes C-130/C-160 (tournent même animation figée, comme à l'origine).
  if (etat.scene) tournerHelices(etat.scene.avions, dt);
  if (etat.figee) return;
  if (etat.lecture) {
    // Vitesse #vit ; « Auto » (0) : ×1 avant tSol puis ×30, arrêt net à tSol.
    const choix = +$("#vit").value;
    const vitesse = choix || (etat.t < etat.tSol ? 1 : 30),
      avant = etat.t;
    etat.t += dt * vitesse;
    if (!choix && avant < etat.tSol && etat.t > etat.tSol) etat.t = etat.tSol;
    if (etat.t >= etat.tFin) {
      etat.t = etat.tFin;
      definirLecture(false);
    }
  }
  animer(dt);
  // Qualité adaptative : moyenne de 50 images au-delà de 45 ms, trois paliers.
  const scene = etat.scene;
  if (scene && document.visibilityState == "visible" && instant > 6e3) {
    mesures.push(dt);
    if (mesures.length >= 50) {
      const moyenne = mesures.reduce((a, b) => a + b) / 50;
      mesures = [];
      if (moyenne > 0.045 && niveauAllegement < 3) {
        niveauAllegement++;
        if (niveauAllegement == 1) scene.renderer.setPixelRatio(1);
        if (niveauAllegement == 2) scene.terrain.alleger();
        if (niveauAllegement == 3) {
          scene.renderer.setPixelRatio(0.75);
          scene.soleil.castShadow = false;
        }
        scene.redimensionner();
      }
    }
  }
  // Toutes les 400 ms : courbe du bilan.
  if (instant - dernierLent > 400) {
    dernierLent = instant;
    emettre("tempsLent", {});
  }
}

/** Démarre la boucle d'animation requestAnimationFrame (Dp d'origine), une seule fois. */
export function demarrerBoucle() {
  if (boucleLancee) return;
  boucleLancee = true;
  instantPrecedent = performance.now();
  requestAnimationFrame(image);
}
