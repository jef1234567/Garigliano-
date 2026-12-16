// Zones réelles de démonstration : Ger-Azet et Wright (bc / PE d'origine).
// Photo et masque des bois importés en texte (data URL) ; relief 7×7.

import { completerZone } from "./cadre.js";
import photoGer from "../donnees/zone_ger_photo.txt?raw";
import boisGer from "../donnees/zone_ger_bois.txt?raw";
import photoWright from "../donnees/zone_wright_photo.txt?raw";
import boisWright from "../donnees/zone_wright_bois.txt?raw";

/** Zones réelles (clé = valeur de reglages.zone), complétées par completerZone au chargement. */
export const ZONES = {
  ger: {
    nom: "Ger-Azet 1800",
    la: 43.2143,
    lo: -0.0678,
    c: [43.214273642908566, -0.06777809908189043],
    L: 1800,
    W: 400,
    axe: 173,
    note: "Dimensions et axe publiés par le BEA-É ; position calée sur la figure du rapport, à environ 20 m près.",
    z: [
      [411.93, 410.35, 424.46, 422.86, 418.07, 417.55, 414.55],
      [415.07, 423.3, 416.68, 428, 426.3, 421.53, 416.42],
      [421.6, 423.21, 422.62, 425.57, 435.62, 426.11, 414.36],
      [430.67, 429.96, 432.89, 436.95, 438.88, 433.79, 419.89],
      [435.49, 440.39, 440.07, 440.54, 445.53, 442.54, 389],
      [445.15, 444.39, 447.49, 441.22, 450.88, 449.18, 349.62],
      [447.29, 458.82, 456.07, 454.93, 460.2, 403.78, 440.09],
    ],
    hla: 0.0225,
    hlo: 0.0308,
    lats: [43.2368, 43.2293, 43.2218, 43.2143, 43.2068, 43.1993, 43.1918],
    lons: [-0.0986, -0.0863, -0.074, -0.0678, -0.0616, -0.0493, -0.037],
    img: photoGer,
    mask: boisGer,
  },
  wright: {
    nom: "Wright (Pau)",
    la: 43.3676,
    lo: -0.434,
    c: [43.3676, -0.4344],
    L: 2200,
    W: 400,
    axe: 126,
    note: "Centre publié dans l'information aéronautique. Longueur déduite du nom « Wright 2200 », axe et largeur estimés sur la photo : à corriger avec le dossier de zone.",
    z: [
      [165.99, 163.72, 173.22, 175.63, 176.14, 176.45, 182.3],
      [167.16, 169.59, 173.66, 175.28, 178.61, 183.68, 186.35],
      [172.58, 173.65, 176.49, 175.41, 179.56, 183.15, 188.16],
      [178.04, 176.86, 177.08, 182.4, 181.27, 185.51, 189.7],
      [175.75, 176.25, 180.49, 182.31, 183.19, 189.14, 191.91],
      [165.47, 181.44, 183.42, 184.64, 185.51, 190.1, 192.63],
      [145.29, 165.91, 174.09, 188, 189.5, 194.59, 193.33],
    ],
    hla: 0.0225,
    hlo: 0.0308,
    lats: [43.390100000000004, 43.382600000000004, 43.3751, 43.3676, 43.3601, 43.3526, 43.3451],
    lons: [-0.4648, -0.4525, -0.4402, -0.434, -0.4278, -0.4155, -0.4032],
    img: photoWright,
    mask: boisWright,
  },
};

// Complète chaque zone (mla, mlo, hx, hy), comme la boucle d'origine.
for (const cle in ZONES) completerZone(ZONES[cle]);
