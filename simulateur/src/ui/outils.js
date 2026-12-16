// Petits outils de l'interface : sélection, échappement HTML, formats de nombres,
// de dates et de durées, canevas, enregistrement de fichiers.

/**
 * Premier élément correspondant au sélecteur CSS [zA, _t].
 * @param {string} sel
 * @returns {Element|null}
 */
export const $ = (sel) => document.querySelector(sel);

/**
 * Échappe & < > " ' pour insérer un texte dans du HTML [hB, esc].
 * @param {*} s
 * @returns {string}
 */
export const echapper = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

/**
 * Nombre au format français avec d décimales ; « – » si non fini [et, nf].
 * @param {number} v
 * @param {number} [d]
 * @returns {string}
 */
export const nombre = (v, d = 0) =>
  isFinite(v) ? v.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }) : "–";

/**
 * Nombre au format français, sans garde (Infinity donne « ∞ ») [RB].
 * @param {number} v
 * @param {number} [d]
 * @returns {string}
 */
export const nombreBrut = (v, d = 0) =>
  v.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d });

/**
 * Secondes → « n min », ou « jamais » si non fini [Wp].
 * @param {number} s
 * @returns {string}
 */
export const minutesOuJamais = (s) => (isFinite(s) ? nombre(s / 60) + " min" : "jamais");

/**
 * Date au format court « lun. 3 févr., 06:00 » [bp, dt].
 * @param {Date} d
 * @returns {string}
 */
export const dateCourte = (d) =>
  d.toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Secondes → « H+12 min » ou « H+1 h 05 » [ao].
 * @param {number} s
 * @returns {string}
 */
export const heurePlusH = (s) => {
  const m = Math.round(s / 60);
  return m < 60 ? "H+" + m + " min" : `H+${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
};

/**
 * Date → valeur d'un champ datetime-local, en heure locale [Xp].
 * @param {Date} d
 * @returns {string}
 */
export const versDatetimeLocal = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

/**
 * Secondes signées → « 1 min 05 s » ou « 1 h 02 » [gc].
 * @param {number} s
 * @returns {string}
 */
export const duree = (s) => {
  const a = Math.abs(Math.round(s));
  return (
    (s < -0.5 ? "−" : "") +
    (a >= 3600
      ? Math.floor(a / 3600) + " h " + String(Math.floor((a % 3600) / 60)).padStart(2, "0")
      : Math.floor(a / 60) + " min " + String(a % 60).padStart(2, "0") + " s")
  );
};

/**
 * Cap → point cardinal en toutes lettres (nord, nord-est…) [zy].
 * @param {number} cap degrés
 * @returns {string}
 */
export const pointCardinal = (cap) =>
  ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"][Math.round(cap / 45) % 8];

/**
 * Cap → « 045° (nord-est) » [KU].
 * @param {number} cap
 * @returns {string}
 */
export const formatCap = (cap) => String(cap).padStart(3, "0") + "° (" + pointCardinal(cap) + ")";

/**
 * Vitesse du vent → « 4,0 m/s (8 kt) » [oc].
 * @param {number} v m/s
 * @returns {string}
 */
export const formatVent = (v) => nombreBrut(v, 1) + " m/s (" + nombreBrut(v / 0.514444) + " kt)";

/**
 * Dimensionne un canevas (rapport de pixels ≤ 2, police 11,5 px) [N de eC, jp].
 * @param {HTMLCanvasElement} canvas
 * @param {number} hauteur hauteur affichée en pixels CSS
 * @param {number} [largeurDefaut] largeur si le canevas n'est pas affiché (300 ; 290 pour le bilan)
 * @returns {[CanvasRenderingContext2D, number, number]} contexte, largeur, hauteur
 */
export function preparerCanvas(canvas, hauteur, largeurDefaut = 300) {
  const ratio = Math.min(2, devicePixelRatio || 1);
  const largeur = canvas.clientWidth || largeurDefaut;
  canvas.style.height = hauteur + "px";
  canvas.width = largeur * ratio;
  canvas.height = hauteur * ratio;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  ctx.font = '11.5px "Segoe UI",system-ui,sans-serif';
  return [ctx, largeur, hauteur];
}

/**
 * Enregistre un fichier : window.claude.use("downloads") s'il existe, sinon lien de
 * téléchargement [z de eC]. La promesse est rejetée en cas d'échec (l'appelant écrit son message).
 * @param {string} nom nom du fichier
 * @param {string} donnees contenu
 * @param {string} type type MIME
 * @returns {Promise<void>}
 */
export async function telecharger(nom, donnees, type) {
  const service = window.claude?.use ? await window.claude.use("downloads") : null;
  if (service) await service.save({ filename: nom, data: donnees });
  else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([donnees], { type }));
    a.download = nom;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
  }
}

/**
 * Téléchargement direct par un lien ajouté au document (plan de chargement d'ext.js).
 * @param {string} nom
 * @param {string} texte
 * @param {string} type
 */
export function telechargerSimple(nom, texte, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texte], { type }));
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
}
