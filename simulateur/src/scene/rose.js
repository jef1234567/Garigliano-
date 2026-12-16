// Rose des vents #ros, orientée selon la direction de la caméra (BM d'origine).
import * as THREE from "three";
import { etat } from "../etat.js";

// Vecteur de travail : direction de la caméra.
const direction = new THREE.Vector3();

/** Dessine la rose des vents #ros (points cardinaux et flèche du vent au sol). */
export function dessinerRose() {
  if (!etat.terrain || !etat.scene) return;
  const canevas = document.querySelector("#ros");
  if (!canevas) return;
  const P = etat.reglages;
  const ctx = canevas.getContext("2d"),
    T = 184;
  ctx.clearRect(0, 0, T, T);
  ctx.save();
  ctx.translate(T / 2, T / 2);
  const d = etat.scene.camera.getWorldDirection(direction),
    cap = Math.atan2(d.z, d.x);
  ctx.fillStyle = "rgba(18,25,27,.8)";
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, 7);
  ctx.fill();
  // Point de la rose à l'angle a (repère de l'axe) et au rayon r.
  const point = (a, r) => [Math.cos(a - cap - Math.PI / 2) * r, Math.sin(a - cap - Math.PI / 2) * r];
  const axe = (P.axe * Math.PI) / 180;
  ctx.font = '600 24px "Segoe UI",sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ["N", "E", "S", "O"].forEach((lettre, k) => {
    ctx.fillStyle = k ? "#a3b1b1" : "#fff";
    ctx.fillText(lettre, ...point((k * Math.PI) / 2 - axe, 70));
  });
  if (P.ventSol > 0) {
    // Flèche dans le sens où souffle le vent au sol.
    const a = ((P.ventDir + 180 - P.axe) * Math.PI) / 180,
      pointe = point(a, 46),
      queue = point(a + Math.PI, 46);
    ctx.strokeStyle = ctx.fillStyle = "#7fb6d9";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(...queue);
    ctx.lineTo(...point(a, 24));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(...pointe);
    ctx.lineTo(...point(a + 0.55, 26));
    ctx.lineTo(...point(a - 0.55, 26));
    ctx.fill();
  }
  ctx.restore();
}
