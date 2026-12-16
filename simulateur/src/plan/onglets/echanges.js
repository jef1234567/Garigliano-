// Onglet « Échanger » : effectif collé, exports, ouverture d'un plan [u.exp de eC].

import { etat } from "../../etat.js";
import { echapper } from "../../ui/outils.js";
import { compagnieExemple } from "../../donnees/unites.js";
import { lireTableauEffectif, tableauEffectif } from "../../calcul/plan/effectif.js";
import { lirePlanFichier } from "../persistance.js";
import { EXPORTS } from "../exports.js";
import { recalculerPlan, remplacerEffectif } from "../plan.js";

// Message écrit dans #xm après une action. L'original redessinait l'onglet de façon
// synchrone avant d'écrire ce message ; le résultat du calcul arrivant maintenant plus
// tard, le message est gardé pour les rendus de ce calcul en cours, puis oublié.
let messageEnAttente = null;

// Écrit un message dans #xm
function ecrireMessage(texte) {
  const xm = document.querySelector("#xm");
  if (xm) xm.textContent = texte;
  messageEnAttente = etat.calculEnCours ? texte : null;
}

/** Onglet Échanger (identifiant « exp »). */
export const onglet = {
  id: "exp",
  titre: "Échanger",
  besoinCalcul: false,

  rendu() {
    // Message gardé seulement si l'onglet était déjà affiché et que le calcul attendu n'est pas fini
    const pc = document.querySelector("#pc");
    if (pc?.dataset.t != "exp" || !etat.calculEnCours) messageEnAttente = null;
    const texte =
      messageEnAttente != null
        ? echapper(messageEnAttente)
        : `${etat.terrain?.z ? "Le calque GeoJSON contient la zone, les points de regroupement, les itinéraires et l'objectif en coordonnées WGS84." : "Le calque GeoJSON demande une vraie zone : choisis Ger-Azet, Wright ou Autre."} Rien n'est envoyé : tout reste dans ce navigateur.`;
    return `<h3>Effectif</h3><p class="h f">Colle un tableau : fonction ; unité ; groupe ; rôle ; binôme ; rang de commandement. Rôle : chef, radio, sante, appui ou para. Mets des fonctions, pas des noms.</p><textarea class="tx" id="cs" rows="7" spellcheck="false" aria-label="Effectif">${echapper(tableauEffectif(etat.plan.L))}</textarea><div class="row f"><button class="bt" id="ci">Utiliser ce tableau</button><button class="bt" id="c0">Compagnie exemple</button></div><h3>Emporter</h3><div class="row"><button class="bt" data-x="fiche">Fiche de saut</button><button class="bt" data-x="csv">Ordre de saut (Excel)</button><button class="bt" data-x="geo">Calque GeoJSON</button><button class="bt" data-x="plan">Enregistrer le plan</button><button class="bt" id="pio">Ouvrir un plan</button><input type="file" id="pif" accept=".json,application/json" hidden></div><p class="h" id="xm">${texte}</p>`;
  },

  clic(bouton) {
    if (bouton.id == "c0") {
      document.querySelector("#cs")?.blur();
      remplacerEffectif(compagnieExemple());
      return true;
    }
    if (bouton.id == "ci") {
      // Effectif collé : entre 2 et 928 paras, aucune ligne illisible
      const [paras, illisibles] = lireTableauEffectif(document.querySelector("#cs").value);
      if (paras.length < 2 || paras.length > 928 || illisibles.length) {
        ecrireMessage(illisibles.length ? `Ligne illisible : ${illisibles[0].slice(0, 60)}` : "Il faut entre 2 et 928 paras.");
        return true;
      }
      remplacerEffectif(paras);
      ecrireMessage(`${paras.length} paras chargés.`);
      return true;
    }
    if (bouton.id == "pio") {
      document.querySelector("#pif")?.click();
      return true;
    }
    if (bouton.dataset.x) {
      EXPORTS[bouton.dataset.x]?.();
      return true;
    }
    return false;
  },

  changement(cible) {
    if (cible.id != "pif") return;
    const fichier = cible.files[0];
    if (!fichier) return;
    fichier
      .text()
      .then((texte) => {
        etat.plan = lirePlanFichier(texte);
        recalculerPlan();
      })
      .catch(() => ecrireMessage("Ce fichier n'est pas un plan de saut de cet outil."));
  },
};
