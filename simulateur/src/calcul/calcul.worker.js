// Fil de calcul (Web Worker) : reçoit {id, entree}, renvoie {id, sortie} ou {id, erreur}.

import { calculer } from "./moteur.js";

self.onmessage = ({ data: { id, entree } }) => {
  let sortie;
  try {
    sortie = calculer(entree);
  } catch (e) {
    self.postMessage({ id, erreur: String(e) });
    return;
  }
  self.postMessage({ id, sortie });
};
