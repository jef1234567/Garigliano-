// Client du fil de calcul : envoie les demandes au Web Worker, ignore les réponses
// périmées (le dernier appel l'emporte) et se replie sur un calcul direct si les
// Workers sont indisponibles.

import { calculer } from "./moteur.js";
import CalculWorker from "./calcul.worker.js?worker&inline";

/** Tirages du résultat rapide (mode progressif) et du résultat complet. */
const TIRAGES_RAPIDES = 6;
const TIRAGES_COMPLETS = 24;

let fil = null; // Worker courant
let filIndisponible = false; // repli définitif sur le calcul direct
let numeroMessage = 0;
let tacheEnVol = null; // { id, resolve, reject } : message envoyé au Worker, sans réponse
let dernierAppel = 0; // numéro du dernier appel de demanderCalcul
let annulerAppelPrecedent = null;

/** Erreur signalant un appel dépassé par un appel plus récent. */
function erreurPerimee() {
  const e = new Error("Calcul périmé");
  e.perime = true;
  return e;
}

/** Crée le Worker à la demande ; renvoie null si impossible. */
function obtenirFil() {
  if (filIndisponible) return null;
  if (fil) return fil;
  try {
    fil = new CalculWorker();
  } catch {
    filIndisponible = true;
    return null;
  }
  fil.onmessage = ({ data }) => {
    const tache = tacheEnVol;
    if (!tache || data.id !== tache.id) return;
    tacheEnVol = null;
    if ("erreur" in data) tache.reject(new Error(data.erreur));
    else tache.resolve(data.sortie);
  };
  fil.onerror = (evt) => {
    // Le Worker n'a pas pu se charger ou a planté : repli sur le calcul direct.
    evt.preventDefault?.();
    const tache = tacheEnVol;
    abandonnerFil();
    filIndisponible = true;
    if (tache) calculDirect(tache);
  };
  return fil;
}

/** Arrête le Worker (calcul en cours abandonné) ; il sera recréé à la demande. */
function abandonnerFil() {
  tacheEnVol = null;
  if (fil) {
    fil.onmessage = fil.onerror = null;
    fil.terminate();
    fil = null;
  }
}

/** Calcul sur le fil principal, différé pour rester asynchrone. */
function calculDirect(tache) {
  tacheEnVol = tache;
  setTimeout(() => {
    if (tache.abandonnee) return;
    if (tacheEnVol === tache) tacheEnVol = null;
    let sortie;
    try {
      sortie = calculer(tache.entree);
    } catch (e) {
      tache.reject(e);
      return;
    }
    tache.resolve(sortie);
  }, 0);
}

/** Exécute un calcul (Worker ou repli) ; abandonne le calcul précédent encore en vol. */
function executer(entree) {
  return new Promise((resolve, reject) => {
    const tache = { id: ++numeroMessage, entree, resolve, reject, abandonnee: false };
    if (tacheEnVol) {
      // Un calcul plus ancien n'est pas revenu : il est périmé, on l'arrête.
      const ancienne = tacheEnVol;
      ancienne.abandonnee = true;
      if (fil) abandonnerFil();
      tacheEnVol = null;
      ancienne.reject(erreurPerimee());
    }
    const f = obtenirFil();
    if (!f) {
      calculDirect(tache);
      return;
    }
    tacheEnVol = tache;
    try {
      f.postMessage({ id: tache.id, entree });
    } catch {
      // Entrée non transmissible : calcul direct.
      calculDirect(tache);
    }
  });
}

/**
 * Demande un calcul au fil de calcul. Le dernier appel l'emporte : la promesse d'un
 * appel devenu périmé est rejetée avec une Error portant perime = true, et son
 * surPartiel n'est plus appelé.
 * @param {{params: object, graine: number, zone: object|null, plan: object|null}} entree
 *   voir calculer() ; tirages est fixé ici
 * @param {{progressif?: boolean, surPartiel?: ((sortie: object) => void) | null}} [options]
 *   progressif avec un plan : résultat rapide (6 tirages) transmis à surPartiel, puis complet (24)
 * @returns {Promise<{res: object, planCalc: object|null}>}
 */
export function demanderCalcul(entree, { progressif = false, surPartiel = null } = {}) {
  const numero = ++dernierAppel;
  const actuel = () => numero === dernierAppel;
  annulerAppelPrecedent?.();
  return new Promise((resolve, reject) => {
    let fini = false;
    const annuler = () => {
      if (fini) return;
      fini = true;
      reject(erreurPerimee());
    };
    annulerAppelPrecedent = annuler;
    const conclure = (f, v) => {
      if (fini) return;
      fini = true;
      if (annulerAppelPrecedent === annuler) annulerAppelPrecedent = null;
      f(v);
    };
    (async () => {
      try {
        if (progressif && entree.plan) {
          const partiel = await executer({ ...entree, tirages: TIRAGES_RAPIDES });
          if (!actuel()) return;
          surPartiel?.(partiel);
          if (!actuel()) return;
        }
        const sortie = await executer({ ...entree, tirages: TIRAGES_COMPLETS });
        if (actuel()) conclure(resolve, sortie);
      } catch (e) {
        if (e?.perime || !actuel()) conclure(reject, erreurPerimee());
        else conclure(reject, e);
      }
    })();
  });
}
