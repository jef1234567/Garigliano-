// Bibliothèque de modèles d'unités génériques (à valider), enregistrée dans
// localStorage, et situations types construites avec elle.

import { CLE_MODELES } from "../plan/persistance.js";

/** Libellés des rôles [ROLES]. */
export const ROLES = { chef: "Chef", radio: "Radio", sante: "Santé", appui: "Arme collective", para: "Combattant" };

/** Armes des modèles [ARMES]. */
export const ARMES = {
  cdt: "Commandement",
  inf: "Infanterie",
  cav: "Cavalerie",
  gen: "Génie",
  art: "Artillerie",
  san: "Santé",
  aut: "Autre",
};

/** Préfixe des codes d'unité par arme [PREF]. */
export const PREFIXES = { cdt: "C", inf: "S", cav: "P", gen: "G", art: "A", san: "M", aut: "U" };

/**
 * Fabrique d'un poste de modèle [p_].
 * @param {string} g groupe
 * @param {string} f fonction
 * @param {string} [r] rôle
 * @param {string} [b] code de binôme
 * @param {number} [s] rang de commandement
 */
export const poste = (g, f, r = "para", b = "", s = 0) => ({ g, f, r, b, s });

/**
 * Bibliothèque d'origine : 19 modèles génériques [DEFMOD].
 * @returns {object[]} modèles { id, arme, nom, court, desc, postes }
 */
export function modelesOrigine() {
  const cbt = [
    poste("Cmd", "Chef de section", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
    poste("Cmd", "Tireur de précision", "appui"),
    poste("Cmd", "Auxiliaire sanitaire", "sante"),
  ];
  for (const n of [1, 2, 3]) {
    const G = "G" + n;
    cbt.push(
      poste(G, "Chef de groupe " + n, "chef", "", 2 + n),
      poste(G, "Mitrailleur", "appui", G + "m"),
      poste(G, "Pourvoyeur mitrailleuse", "para", G + "m"),
      poste(G, "Tireur antichar", "appui", G + "a"),
      poste(G, "Aide antichar", "para", G + "a"),
      poste(G, "Chef d'équipe 1", "para", G + "1"),
      poste(G, "Grenadier 1", "para", G + "1"),
      poste(G, "Chef d'équipe 2", "para", G + "2"),
      poste(G, "Grenadier 2", "para", G + "2"),
    );
  }
  const app = [poste("Cmd", "Chef de section appui", "chef", "", 1)];
  for (const n of [1, 2])
    app.push(
      poste("Missile " + n, "Chef de pièce missile " + n, "chef", "", 1 + n),
      poste("Missile " + n, "Tireur missile " + n, "appui", "ms" + n),
      poste("Missile " + n, "Pourvoyeur missile " + n, "para", "ms" + n),
    );
  app.push(
    poste("Mortier", "Chef de pièce mortier", "chef", "", 4),
    poste("Mortier", "Pointeur mortier", "appui", "mo"),
    poste("Mortier", "Chargeur mortier", "para", "mo"),
    poste("Mortier", "Pourvoyeur mortier 1", "para", "mp"),
    poste("Mortier", "Pourvoyeur mortier 2", "para", "mp"),
  );
  const cdu = [
    poste("Cmd", "Commandant d'unité", "chef", "1", 1),
    poste("Cmd", "Radio CDU", "radio", "1"),
    poste("Cmd", "Officier adjoint", "chef", "2", 2),
    poste("Cmd", "Radio OA", "radio", "2"),
    poste("Cmd", "Adjudant d'unité", "chef", "", 3),
    poste("Cmd", "Transmetteur", "radio"),
    poste("Santé", "Médecin", "sante", "m"),
    poste("Santé", "Infirmier", "sante", "m"),
    poste("Santé", "Auxiliaire sanitaire 1", "sante", "x"),
    poste("Santé", "Auxiliaire sanitaire 2", "sante", "x"),
    poste("Drone", "Télépilote drone", "para", "d"),
    poste("Drone", "Aide télépilote", "para", "d"),
  ];
  const mmp = [
    poste("Cmd", "Chef de section antichar", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
  ];
  for (const n of [1, 2, 3])
    mmp.push(
      poste("Poste " + n, "Chef de poste MMP " + n, "chef", "", 2 + n),
      poste("Poste " + n, "Tireur MMP " + n, "appui", "p" + n),
      poste("Poste " + n, "Pourvoyeur MMP " + n, "para", "p" + n),
    );
  const te = [poste("Cmd", "Chef de groupe tireurs d'élite", "chef", "c", 1), poste("Cmd", "Radio", "radio", "c")];
  for (const n of [1, 2])
    te.push(
      poste("Binôme " + n, "Tireur d'élite " + n, "appui", "b" + n),
      poste("Binôme " + n, "Observateur " + n, "para", "b" + n),
    );
  const pel = [
    poste("Cmd", "Chef de peloton", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
  ];
  for (const n of [1, 2, 3])
    for (const v of [1, 2]) {
      const G = "Patrouille " + n;
      pel.push(
        poste(G, `Chef d'engin VBL ${n}.${v}`, "chef", "", v == 1 ? 2 + n : 0),
        poste(G, `Pilote VBL ${n}.${v}`, "para", "v" + n + v),
        poste(G, `Tireur VBL ${n}.${v}`, "appui", "v" + n + v),
      );
    }
  const gen = [
    poste("Cmd", "Chef de section génie", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
    poste("Cmd", "Auxiliaire sanitaire", "sante"),
  ];
  for (const n of [1, 2, 3]) {
    const G = "G" + n;
    gen.push(
      poste(G, "Chef de groupe " + n, "chef", "", 2 + n),
      poste(G, "Démineur 1", "para", G + "d"),
      poste(G, "Démineur 2", "para", G + "d"),
      poste(G, "Sapeur destructions 1", "para", G + "s"),
      poste(G, "Sapeur destructions 2", "para", G + "s"),
      poste(G, "Mitrailleur", "appui", G + "m"),
      poste(G, "Pourvoyeur", "para", G + "m"),
      poste(G, "Sapeur", "para"),
    );
  }
  const eod = [
    poste("Équipe", "Chef d'équipe NEDEX", "chef", "", 1),
    poste("Équipe", "Opérateur NEDEX 1", "para", "o"),
    poste("Équipe", "Opérateur NEDEX 2", "para", "o"),
    poste("Équipe", "Radio", "radio"),
  ];
  const obs = [
    poste("Équipe", "Chef d'équipe d'observation", "chef", "c", 1),
    poste("Équipe", "Radio", "radio", "c"),
    poste("Équipe", "Observateur", "appui", "o"),
    poste("Équipe", "Aide observateur", "para", "o"),
  ];
  const mo = [
    poste("Pièce", "Chef de pièce 120", "chef", "", 1),
    poste("Pièce", "Pointeur", "appui", "a"),
    poste("Pièce", "Chargeur", "para", "a"),
    poste("Pièce", "Pourvoyeur 1", "para", "b"),
    poste("Pièce", "Pourvoyeur 2", "para", "b"),
    poste("Pièce", "Radio", "radio"),
  ];
  const san = [
    poste("Équipe", "Médecin", "sante", "m", 1),
    poste("Équipe", "Infirmier", "sante", "m"),
    poste("Équipe", "Auxiliaire sanitaire 1", "sante", "x"),
    poste("Équipe", "Auxiliaire sanitaire 2", "sante", "x"),
  ];
  const c40 = [
    poste("Cmd", "Chef de section", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
    poste("Appui", "Chef de groupe appui", "chef", "", 6),
    poste("Appui", "Tireur antichar 1", "appui", "a1"),
    poste("Appui", "Pourvoyeur antichar 1", "para", "a1"),
    poste("Appui", "Tireur antichar 2", "appui", "a2"),
    poste("Appui", "Pourvoyeur antichar 2", "para", "a2"),
  ];
  for (const n of [1, 2, 3]) {
    const G = "G" + n;
    c40.push(
      poste(G, "Chef de groupe " + n, "chef", "", 2 + n),
      poste(G, "Tireur de précision", "appui"),
      poste(G, "Mitrailleur", "appui", G + "m"),
      poste(G, "Pourvoyeur mitrailleuse", "para", G + "m"),
      poste(G, "Chef d'équipe 1", "para", G + "1"),
      poste(G, "Grenadier-voltigeur 1", "para", G + "1"),
      poste(G, "Grenadier-voltigeur 2", "para", G + "1"),
      poste(G, "Chef d'équipe 2", "para", G + "2"),
      poste(G, "Grenadier-voltigeur 3", "para", G + "2"),
      poste(G, "Grenadier-voltigeur, aux. sanitaire", "sante", G + "2"),
    );
  }
  const sca = [
    poste("Cmd", "Commandant d'unité", "chef", "1", 1),
    poste("Cmd", "Radio CDU", "radio", "1"),
    poste("Cmd", "Officier adjoint", "chef", "2", 2),
    poste("Cmd", "Radio OA", "radio", "2"),
    poste("Cmd", "Adjudant d'unité", "chef", "", 3),
    poste("Cmd", "Transmetteur", "radio"),
    poste("Santé", "Infirmier", "sante", "m"),
    poste("Santé", "Auxiliaire sanitaire 1", "sante", "m"),
    poste("Santé", "Auxiliaire sanitaire 2", "sante"),
    poste("Drone", "Télépilote drone", "para", "d"),
    poste("Drone", "Aide télépilote", "para", "d"),
    poste("Tireurs d'élite", "Tireur d'élite 1", "appui", "t1"),
    poste("Tireurs d'élite", "Observateur 1", "para", "t1"),
    poste("Tireurs d'élite", "Tireur d'élite 2", "appui", "t2"),
    poste("Tireurs d'élite", "Observateur 2", "para", "t2"),
    poste("Feux", "Observateur appui feux", "appui", "f"),
    poste("Feux", "Radio appui feux", "radio", "f"),
    poste("Logistique", "Sous-officier logistique", "para", "l"),
    poste("Logistique", "Aide logistique", "para", "l"),
  ];
  const te2 = [
    poste("Cmd", "Chef de section tireurs d'élite", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
  ];
  for (const n of [1, 2, 3])
    te2.push(
      poste("Binôme " + n, "Tireur d'élite Hécate II " + n, "appui", "b" + n),
      poste("Binôme " + n, "Observateur " + n, "para", "b" + n),
    );
  const reco = [
    poste("Cmd", "Chef de section reconnaissance", "chef", "c", 1),
    poste("Cmd", "Radio", "radio", "c"),
    poste("Cmd", "Adjoint", "chef", "", 2),
  ];
  for (const n of [1, 2, 3]) {
    const G = "Équipe " + n;
    reco.push(
      poste(G, "Chef d'équipe " + n, "chef", "", 2 + n),
      poste(G, "Radio équipe " + n, "radio", G),
      poste(G, "Éclaireur " + n + "a", "para", G),
      poste(G, "Éclaireur " + n + "b", "appui", "x" + n),
      poste(G, "Éclaireur " + n + "c", "para", "x" + n),
    );
  }
  const gcp = [
    poste("Groupe", "Chef de groupe commando", "chef", "c", 1),
    poste("Groupe", "Adjoint", "chef", "", 2),
    poste("Groupe", "Radio", "radio", "c"),
    poste("Groupe", "Infirmier commando", "sante"),
    poste("Groupe", "Tireur d'élite", "appui", "t"),
    poste("Groupe", "Observateur", "para", "t"),
    poste("Groupe", "Commando 1", "para", "a"),
    poste("Groupe", "Commando 2", "para", "a"),
    poste("Groupe", "Commando 3", "para", "b"),
    poste("Groupe", "Commando 4", "para", "b"),
  ];
  const dro = [
    poste("Cmd", "Chef de section drones et robotique", "chef", "", 1),
    poste("Cmd", "Radio", "radio"),
    poste("Drone 1", "Télépilote 1", "para", "d1"),
    poste("Drone 1", "Aide télépilote 1", "para", "d1"),
    poste("Drone 2", "Télépilote 2", "para", "d2"),
    poste("Drone 2", "Aide télépilote 2", "para", "d2"),
    poste("Robot", "Opérateur robot", "para", "r"),
    poste("Robot", "Aide opérateur", "para", "r"),
  ];
  const mis = [
    poste("Poste", "Chef de poste Mistral", "chef", "", 1),
    poste("Poste", "Tireur Mistral", "appui", "m"),
    poste("Poste", "Pourvoyeur, radio", "radio", "m"),
  ];
  const pc = [
    poste("Cmd", "Chef du GTIA", "chef", "1", 1),
    poste("Cmd", "Radio du chef", "radio", "1"),
    poste("Cmd", "Officier adjoint", "chef", "2", 2),
    poste("Cmd", "Radio OA", "radio", "2"),
    poste("Opérations", "Chef opérations", "chef", "", 3),
    poste("Opérations", "Officier opérations", "chef"),
    poste("Opérations", "Officier renseignement", "para"),
    poste("Opérations", "Officier appui feux", "appui"),
    poste("Opérations", "Officier logistique", "para"),
    poste("Transmissions", "Chef transmissions", "chef"),
    poste("Transmissions", "Transmetteur 1", "radio", "t"),
    poste("Transmissions", "Transmetteur 2", "radio", "t"),
    poste("Transmissions", "Transmetteur satellite", "radio"),
    poste("Santé", "Médecin", "sante", "m"),
    poste("Santé", "Infirmier", "sante", "m"),
    poste("Protection", "Garde du PC", "para"),
  ];
  return [
    {
      id: "pc-gtia",
      arme: "cdt",
      nom: "Poste de commandement de GTIA (léger)",
      court: "PC GTIA",
      desc: "Commandement, opérations, transmissions, santé.",
      postes: pc,
    },
    {
      id: "inf-sca",
      arme: "cdt",
      nom: "Section de commandement et d'appui (19)",
      court: "Cdt et appui",
      desc: "Format « Au contact » : commandement, santé, drone, tireurs d'élite, appui feux, logistique.",
      postes: sca,
    },
    {
      id: "inf-cbt40",
      arme: "inf",
      nom: "Section de combat « Au contact » (38)",
      court: "Section",
      desc: "Commandement 3, groupe d'appui 5 (deux postes antichar), trois groupes de combat de 10. La source annonce « 40 » mais son détail fait 38 ; la répartition des postes dans les groupes est une hypothèse.",
      postes: c40,
    },
    {
      id: "inf-cdt",
      arme: "cdt",
      nom: "Commandement de compagnie",
      court: "Commandement",
      desc: "Chef, adjoints, transmissions, santé, drone.",
      postes: cdu,
    },
    {
      id: "inf-cbt",
      arme: "inf",
      nom: "Section de combat (format 32)",
      court: "Section",
      desc: "Commandement de section et trois groupes de combat de 9.",
      postes: cbt,
    },
    {
      id: "inf-app",
      arme: "inf",
      nom: "Section d'appui",
      court: "Appui",
      desc: "Deux pièces missile et une pièce mortier.",
      postes: app,
    },
    {
      id: "inf-mmp",
      arme: "inf",
      nom: "Section antichar MMP",
      court: "Antichar",
      desc: "Trois postes de tir MMP.",
      postes: mmp,
    },
    {
      id: "inf-te",
      arme: "inf",
      nom: "Groupe de tireurs d'élite",
      court: "Tireurs d'élite",
      desc: "Deux binômes tireur et observateur.",
      postes: te,
    },
    {
      id: "inf-te2",
      arme: "inf",
      nom: "Section de tireurs d'élite (Hécate II)",
      court: "Section TE",
      desc: "Compagnie d'appui : trois binômes 12,7 mm.",
      postes: te2,
    },
    {
      id: "inf-reco",
      arme: "inf",
      nom: "Section de reconnaissance",
      court: "Reconnaissance",
      desc: "Compagnie d'appui : trois équipes d'éclairage.",
      postes: reco,
    },
    {
      id: "inf-gcp",
      arme: "inf",
      nom: "Groupe commando parachutiste (GCP)",
      court: "GCP",
      desc: "Compagnie d'appui ; composition réelle non publique.",
      postes: gcp,
    },
    {
      id: "inf-dro",
      arme: "inf",
      nom: "Section drones et robotique",
      court: "Drones",
      desc: "Compagnie d'appui : drones et robot.",
      postes: dro,
    },
    {
      id: "cav-pel",
      arme: "cav",
      nom: "Peloton ERIAC (équipages VBL)",
      court: "Peloton ERIAC",
      desc: "Escadron de reconnaissance et d'investigation antichar (1er RHP) ; VBL et Grizzly livrés par ailleurs.",
      postes: pel,
    },
    {
      id: "gen-sct",
      arme: "gen",
      nom: "Section de combat du génie",
      court: "Section génie",
      desc: "Commandement et trois groupes : déminage, destructions.",
      postes: gen,
    },
    {
      id: "gen-eod",
      arme: "gen",
      nom: "Équipe NEDEX",
      court: "NEDEX",
      desc: "Neutralisation des explosifs.",
      postes: eod,
    },
    {
      id: "art-obs",
      arme: "art",
      nom: "Équipe d'observation d'artillerie",
      court: "Observation",
      desc: "Guidage et réglage des feux.",
      postes: obs,
    },
    {
      id: "art-mo",
      arme: "art",
      nom: "Pièce de mortier de 120 RTF1",
      court: "Pièce 120",
      desc: "35e RAP ; servants seuls, arme livrée par ailleurs.",
      postes: mo,
    },
    {
      id: "art-mis",
      arme: "art",
      nom: "Poste sol-air Mistral",
      court: "Mistral",
      desc: "Batterie sol-air du 35e RAP.",
      postes: mis,
    },
    {
      id: "san-eq",
      arme: "san",
      nom: "Équipe médicale",
      court: "Équipe médicale",
      desc: "Médecin, infirmier, deux auxiliaires.",
      postes: san,
    },
  ];
}

// Bibliothèque chargée au premier appel de bibliotheque() [LIB] et modèles supprimés [LDEL]
let biblio = null;
let supprimes = [];

// Lecture et fusion avec les modèles d'origine (sauf ceux supprimés par l'utilisateur)
function chargerBibliotheque() {
  let lue = null;
  supprimes = [];
  try {
    lue = JSON.parse(localStorage.getItem(CLE_MODELES) || "null");
    supprimes = JSON.parse(localStorage.getItem(CLE_MODELES + "-sup") || "[]");
  } catch {}
  if (!Array.isArray(lue) || !lue.length) lue = modelesOrigine();
  else modelesOrigine().forEach((m) => lue.some((x) => x.id == m.id) || supprimes.includes(m.id) || lue.push(m));
  biblio = lue;
}

/**
 * Modèles de la bibliothèque (chargés et fusionnés au premier appel) [LIB].
 * Le tableau peut être remplacé (retablirModeles) : le relire à chaque usage.
 * @returns {object[]}
 */
export function bibliotheque() {
  if (!biblio) chargerBibliotheque();
  return biblio;
}

/** Enregistre la bibliothèque (erreurs ignorées) [libSave]. */
export function sauverBibliotheque() {
  try {
    localStorage.setItem(CLE_MODELES, JSON.stringify(bibliotheque()));
  } catch {}
}

/**
 * Modèle par identifiant [modele].
 * @param {string} id
 * @returns {object|undefined}
 */
export const modele = (id) => bibliotheque().find((m) => m.id == id);

// Singulier et pluriel de chaque rôle dans un résumé
const LIBELLES_RESUME = {
  chef: ["chef", "chefs"],
  radio: ["radio", "radios"],
  sante: ["santé", "santé"],
  appui: ["arme coll.", "armes coll."],
  para: ["combattant", "combattants"],
};

/**
 * Résumé des rôles d'une liste de paras ou de postes : « 3 chefs · 2 radios · … » [resume].
 * @param {{r: string}[]} L
 * @returns {string}
 */
export function resumeRoles(L) {
  const c = {};
  L.forEach((p) => (c[p.r] = (c[p.r] || 0) + 1));
  return Object.keys(ROLES)
    .filter((r) => c[r])
    .map((r) => {
      const [un, plusieurs] = LIBELLES_RESUME[r];
      return `${c[r]} ${c[r] > 1 ? plusieurs : un}`;
    })
    .join(" · ");
}

/**
 * Situations types : liste de [modèle, nombre, nom] [SIT].
 * c120 : compagnie (120) ; c139 : compagnie « Au contact » (133) ; enu : GTIA ENU TAP.
 */
export const SITUATIONS_TYPES = {
  c120: [
    ["inf-cdt", 1, "Commandement"],
    ["inf-cbt", 3, "Section"],
    ["inf-app", 1, "Appui"],
  ],
  c139: [
    ["inf-sca", 1, "Cdt et appui"],
    ["inf-cbt40", 3, "Section"],
  ],
  enu: [
    ["pc-gtia", 1, "PC GTIA"],
    ...[1, 2, 3, 4].flatMap((k) => [
      ["inf-sca", 1, `Cie ${k} · Cdt et appui`],
      ["inf-cbt40", 3, `Cie ${k} · Section`],
    ]),
    ["inf-te2", 1, "Tireurs d'élite"],
    ["inf-reco", 1, "Reconnaissance"],
    ["inf-gcp", 1, "GCP"],
    ["inf-dro", 1, "Drones"],
    ["inf-mmp", 1, "Antichar MMP"],
    ["art-mo", 2, "Pièce 120"],
    ["gen-sct", 2, "Section génie"],
    ["gen-eod", 1, "NEDEX"],
    ["art-obs", 3, "Observation"],
    ["art-mis", 2, "Mistral"],
    ["cav-pel", 1, "Peloton ERIAC"],
    ["san-eq", 2, "Équipe médicale"],
  ],
};

/**
 * Ajoute un nouveau modèle (un chef) en fin de bibliothèque [mln]. N'enregistre pas.
 * @returns {string} identifiant du modèle créé
 */
export function ajouterModele() {
  const id = "m" + Date.now().toString(36);
  bibliotheque().push({
    id,
    arme: "inf",
    nom: "Nouveau modèle",
    court: "Élément",
    desc: "",
    postes: [poste("Cmd", "Chef", "chef", "", 1)],
  });
  return id;
}

/**
 * Duplique un modèle juste après lui [mld]. N'enregistre pas.
 * @param {string} id
 * @returns {string} identifiant de la copie
 */
export function dupliquerModele(id) {
  const lib = bibliotheque();
  const i = lib.findIndex((m) => m.id == id);
  const m = lib[i];
  const nouveau = "m" + Date.now().toString(36);
  lib.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(m)), id: nouveau, nom: m.nom + " (copie)" });
  return nouveau;
}

/**
 * Supprime un modèle et mémorise sa suppression (clé « -sup ») [mlx]. N'enregistre pas la bibliothèque.
 * @param {string} id
 * @returns {string} identifiant du modèle à sélectionner ensuite (le précédent)
 */
export function supprimerModele(id) {
  const lib = bibliotheque();
  const i = lib.findIndex((m) => m.id == id);
  const m = lib[i];
  lib.splice(i, 1);
  supprimes.push(m.id);
  try {
    localStorage.setItem(CLE_MODELES + "-sup", JSON.stringify(supprimes));
  } catch {}
  return lib[Math.max(0, i - 1)].id;
}

/**
 * Remplace toute la bibliothèque par les modèles d'origine [mlr]. N'enregistre pas.
 * @returns {string} identifiant du modèle à sélectionner (le deuxième)
 */
export function retablirModeles() {
  biblio = modelesOrigine();
  supprimes = [];
  try {
    localStorage.removeItem(CLE_MODELES + "-sup");
  } catch {}
  return biblio[1].id;
}
