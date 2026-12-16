// Données des unités : ordre de tri, noms par défaut, rôles clés, palette
// et compagnie exemple. Module pur (utilisable dans le Web Worker).

/** Ordre de tri par défaut des unités [mc]. */
export const ORDRE_UNITES = ["S1", "CDT", "S2", "APP", "S3"];

/** Noms par défaut des unités de la compagnie exemple [Oc] (copie modifiable : etat.nomsUnites). */
export const NOMS_UNITES = Object.freeze({
  CDT: "Commandement",
  S1: "Section 1",
  S2: "Section 2",
  S3: "Section 3",
  APP: "Appui",
});

/** Rôles suivis dans la répartition, avec leur libellé pluriel [qE]. */
export const ROLES_CLES = {
  chef: "Chefs",
  radio: "Radios",
  sante: "Santé",
  appui: "Armes collectives",
};

/** Palette de 8 couleurs d'unités [uc]. */
export const COULEURS_UNITES = ["#5fb3e8", "#f2c14e", "#7fd08a", "#e07be0", "#ff8f5a", "#9aa5ff", "#5fd6c8", "#d9d9d9"];

/**
 * Construit la compagnie exemple de 120 paras [VU].
 * Un para : { id, f (fonction), u (unité), g (groupe), r (rôle), b (binôme), s (rang de commandement) }.
 * @returns {object[]}
 */
export function compagnieExemple() {
  const paras = [];
  let id = 0;
  const ajouter = (u, g, f, r = "para", b = "", s = 0) => paras.push({ id: ++id, f, u, g, r, b, s });

  // Commandement de la compagnie
  ajouter("CDT", "Cmd", "Commandant d'unité", "chef", "cdt1", 1);
  ajouter("CDT", "Cmd", "Radio CDU", "radio", "cdt1");
  ajouter("CDT", "Cmd", "Officier adjoint", "chef", "cdt2", 2);
  ajouter("CDT", "Cmd", "Radio OA", "radio", "cdt2");
  ajouter("CDT", "Cmd", "Adjudant d'unité", "chef", "", 3);
  ajouter("CDT", "Cmd", "Transmetteur", "radio");
  ajouter("CDT", "Santé", "Médecin", "sante", "med");
  ajouter("CDT", "Santé", "Infirmier", "sante", "med");
  ajouter("CDT", "Santé", "Auxiliaire sanitaire 1", "sante", "aux");
  ajouter("CDT", "Santé", "Auxiliaire sanitaire 2", "sante", "aux");
  ajouter("CDT", "Drone", "Télépilote drone", "para", "dro");
  ajouter("CDT", "Drone", "Aide télépilote", "para", "dro");

  // Trois sections de combat
  for (const n of [1, 2, 3]) {
    const section = "S" + n;
    const pre = section.toLowerCase();
    ajouter(section, "Cmd", "Chef de section", "chef", pre + "c", 1);
    ajouter(section, "Cmd", "Radio", "radio", pre + "c");
    ajouter(section, "Cmd", "Adjoint", "chef", "", 2);
    ajouter(section, "Cmd", "Tireur de précision", "appui");
    ajouter(section, "Cmd", "Auxiliaire sanitaire", "sante");
    for (const k of [1, 2, 3]) {
      const groupe = "G" + k;
      const bin = pre + groupe;
      ajouter(section, groupe, "Chef de groupe " + k, "chef", "", 2 + k);
      ajouter(section, groupe, "Mitrailleur", "appui", bin + "m");
      ajouter(section, groupe, "Pourvoyeur mitrailleuse", "para", bin + "m");
      ajouter(section, groupe, "Tireur antichar", "appui", bin + "a");
      ajouter(section, groupe, "Aide antichar", "para", bin + "a");
      ajouter(section, groupe, "Chef d'équipe 1", "para", bin + "1");
      ajouter(section, groupe, "Grenadier 1", "para", bin + "1");
      ajouter(section, groupe, "Chef d'équipe 2", "para", bin + "2");
      ajouter(section, groupe, "Grenadier 2", "para", bin + "2");
    }
  }

  // Section d'appui
  ajouter("APP", "Cmd", "Chef de section appui", "chef", "", 1);
  for (const k of [1, 2]) {
    ajouter("APP", "Missile " + k, "Chef de pièce missile " + k, "chef", "", 1 + k);
    ajouter("APP", "Missile " + k, "Tireur missile " + k, "appui", "ms" + k);
    ajouter("APP", "Missile " + k, "Pourvoyeur missile " + k, "para", "ms" + k);
  }
  ajouter("APP", "Mortier", "Chef de pièce mortier", "chef", "", 4);
  ajouter("APP", "Mortier", "Pointeur mortier", "appui", "mo");
  ajouter("APP", "Mortier", "Chargeur mortier", "para", "mo");
  ajouter("APP", "Mortier", "Pourvoyeur mortier 1", "para", "mp");
  ajouter("APP", "Mortier", "Pourvoyeur mortier 2", "para", "mp");
  return paras;
}
