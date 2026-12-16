// Point d'entrée : démarre l'interface dans l'ordre de l'original (voir docs/contrat.md § 8).

import "./ui/styles.css";
import { etat } from "./etat.js";
import { NOMS_UNITES } from "./donnees/unites.js";
import { CLE_METEO, chargerReglages, lireJSON } from "./plan/persistance.js";
import { construireReglages, synchroniserReglages } from "./ui/reglages.js";
import { construireBilan } from "./ui/bilan.js";
import { construireChronologie, definirLecture } from "./ui/chronologie.js";
import { basculerPlan, brancherInterface, changerPhase, changerZone, recalculer } from "./ui/app.js";
import { creerScene } from "./scene/scene.js";
import { brancherCameras, construireBoutonsCamera } from "./scene/cameras.js";
import { demarrerBoucle } from "./scene/animation.js";
import { interfaceTerrain } from "./terrain/echantillon.js";
import { appliquerNomsUnites, initialiserPlan, rendre } from "./plan/plan.js";
import { integrerReglages } from "./plan/onglets/reglagesIntegres.js";
import { brancherCabines } from "./plan/cabines.js";
import { brancherMeteo } from "./plan/onglets/meteo.js";

// 1-2. État de départ : affichage, réglages enregistrés, noms d'unités, dernière météo
etat.mobile = matchMedia("(max-width:900px),(pointer:coarse)").matches;
etat.reglages = chargerReglages();
etat.nomsUnites = { ...NOMS_UNITES };
etat.meteo = lireJSON(CLE_METEO, null);

// 3. Panneaux fixes
construireReglages();
construireBilan();
construireChronologie();
construireBoutonsCamera();

// 4. Scène 3D (null si WebGL est refusé)
etat.scene = creerScene();
if (etat.scene) brancherCameras(etat.scene);

// 5. Écouteurs de l'interface
brancherInterface();

// 6. Terrain école en attendant le premier calcul
etat.terrain = interfaceTerrain(etat.reglages, null);

// 7. Planification, réglages intégrés, cabines, météo
initialiserPlan();
integrerReglages();
brancherCabines();
brancherMeteo();

// 8. Zone de départ : premier calcul sur le terrain école, puis zone enregistrée chargée
{
  const zone = etat.reglages.zone;
  etat.reglages.zone = "ecole";
  synchroniserReglages();
  if (zone != "ecole") {
    etat.reglages.zone = zone;
    const copie = { ...etat.reglages };
    recalculer();
    etat.reglages = { ...copie };
    changerZone("garde");
  } else recalculer();
}

// 9. Lecture et boucle d'animation
definirLecture(true);
demarrerBoucle();

// 10. Planification active, phase Préparer
appliquerNomsUnites();
basculerPlan();
changerPhase(false);
rendre();
