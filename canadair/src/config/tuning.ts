// Réglages centralisés. Aucun nombre magique ailleurs dans le code.
// Les grandeurs de jeu sont en « px » d'un plan de profil 2D (x vers la droite, y vers le bas) :
// c'est la logique éprouvée de la version 2D. L'affichage 3D convertit ces unités (section `render`).
// Objet modifiable : le panneau debug change ces valeurs en direct.

export const tuning = {
  /** Plan de jeu logique : hauteur fixe, largeur visible variable. */
  world: {
    height: 720,
    /** Largeur de référence (écran 16:9). */
    width: 1280,
  },

  /** Vol. Vitesses en px/s, durées en s. */
  flight: {
    scrollSpeed: 220,
    /** Vitesse quand on repart vers le lac (retour pour écoper). */
    returnSpeed: 380,
    scoopSpeed: 140,
    /** Accélération pour passer d'une vitesse à l'autre, en px/s². */
    speedChangeRate: 200,
    /** Lissage du suivi du doigt (fraction de l'écart rattrapée par image à 60 images/s). */
    followSmoothing: 0.12,
    maxClimbRateEmpty: 260,
    maxClimbRateFull: 150,
    maxDescentRate: 320,
    /** Altitude la plus haute (y minimal). */
    ceilingY: 130,
    /** Demi-hauteur de la boîte de collision de l'avion. */
    hitboxHalfHeight: 18,
    /** Demi-tour automatique : durée et distance au bout du monde où il commence. */
    turnDurationS: 1.6,
    turnMarginPx: 160,
    /** Rebond sur arbres ou sol : vitesse de remontée, freinage et durée sans contrôle. */
    bounceSpeed: 240,
    bounceDecel: 480,
    bounceLockS: 0.5,
    /** Délai minimal entre deux chocs comptés. */
    hitCooldownS: 1.5,
    /** Inclinaison : degrés par px/s de vitesse verticale, maximum et lissage. */
    tiltPerSpeed: 0.08,
    maxTiltDeg: 18,
    tiltSmoothing: 0.15,
    /** Pas de temps maximal d'une mise à jour. */
    maxStepS: 0.05,
    /** Fréquence de référence des lissages exprimés « par image ». */
    referenceFps: 60,
  },

  /** Écopage et décollage. Masses en tonnes. */
  scoop: {
    tankCount: 2,
    tankCapacityT: 3,
    /** Durée pour remplir toutes les soutes. */
    scoopTimeFullS: 6,
    /** Hauteur de la bande d'écopage au-dessus de l'eau. */
    scoopBandHeight: 40,
    /** Distance avant la rive où apparaît l'alerte « Remonte ! ». */
    pullUpWarningDistance: 500,
    pullUpClearance: 20,
    treeHitWaterLossT: 1,
    /** Longueur de lac ajoutée à l'écopage complet : descente, freinage et remontée. */
    lakeMarginPx: 500,
  },

  /** Largage : point d'impact calculé, écoulement en tranches. */
  drop: {
    /** Gravité de la chute de l'eau, en px/s². */
    gravity: 600,
    /** Dérive due au vent, en px/s pour un vent de force 1. */
    windDriftSpeed: 120,
    /** Largeur arrosée proportionnelle à la hauteur, avec un minimum. */
    widthPerHeight: 0.8,
    minWidth: 64,
    /** Bandes de hauteur au-dessus du sol : verte, jaune, grise. */
    greenMax: 180,
    yellowMax: 300,
    efficiencyGreen: 1,
    efficiencyYellow: 0.7,
    efficiencyGrey: 0.3,
    /** L'ombre de visée n'apparaît qu'à cette distance du feu (approche). */
    approachDistance: 900,
    /** Gouttes décoratives par soute. */
    particleCount: 160,
    /** Durée de l'écoulement d'une soute et nombre de tranches. */
    releaseDurationS: 1.2,
    releaseSlices: 8,
  },

  /** Second Canadair (ailier) : suit la trajectoire du joueur et largue avec lui. */
  wingman: {
    enabled: true,
    drops: true,
    /** Retard sur la trajectoire du joueur, en secondes. */
    delayS: 1.4,
    /** Décalage en hauteur (px, négatif = plus haut). */
    offsetY: -40,
  },

  /** Modèle du feu. Intensité de 0 (éteint) à 3 (gros feu). */
  fire: {
    fireTickMs: 500,
    cellSize: 32,
    maxIntensity: 3,
    /** Probabilité de propagation à une voisine par tick, à intensité maximale et sans vent. */
    spreadBase: 0.2,
    /** Bonus sous le vent, multiplié par la force du vent (0 à 1). */
    spreadWindBonus: 0.15,
    /** Réduction contre le vent (fraction de spreadBase retirée, multipliée par la force du vent). */
    spreadUpwindPenalty: 0.5,
    growthPerTick: 0.25,
    /** Combustible consommé par tick à intensité maximale. */
    fuelBurnPerTick: 0.006,
    burnoutPerTick: 0.5,
    /** Au-delà de cette humidité, une cellule ne peut pas s'allumer. */
    wetBlockThreshold: 0.3,
    wetDecayPerS: 0.03,
    /** Effet d'une tonne d'eau reçue par une cellule : assez fort pour éteindre les flammes touchées. */
    waterIntensityPerT: 12,
    waterWetnessPerT: 2,
    /** Maisons : délai d'exposition à une voisine d'intensité ≥ 2, puis perte de protection par seconde. */
    houseDamageDelay: 4,
    houseDamageIntensity: 2,
    houseDamagePerS: 0.1,
    fuel: { grass: 0.5, tree: 1, house: 1, road: 0, water: 0 },
    flammability: { grass: 1.2, tree: 1, house: 0, road: 0, water: 0 },
  },

  /** Pompiers au sol : ils arrosent le feu le plus proche et éteignent les petites flammes. */
  firefighters: {
    reach: 4,
    sprayPerS: 0.8,
    maxIntensity: 1,
    intervalS: 0.5,
    wetness: 0.5,
  },

  /** Fin de partie. */
  scoring: {
    endDelayMs: 1500,
  },

  /** Simulation « joueur parfait ». */
  simulation: {
    stepS: 1 / 30,
    maxDurationS: 300,
    /** Hauteur de croisière du bas de l'avion au-dessus du sol. */
    cruiseHeight: 150,
    retargetDelayS: 2,
  },

  /** Passage du plan de jeu (px) à la scène 3D (mètres). */
  render: {
    /** Mètres par px du plan de jeu. */
    metersPerPx: 0.1,
    /** Champ vertical de la caméra (degrés) et marge de défilement devant l'avion (fraction de largeur). */
    cameraFov: 38,
    cameraLead: 0.18,
    cameraFollowLerp: 0.08,
    /** Hauteur visée par la caméra (y du plan de jeu) : milieu exact, pour que le doigt corresponde à la hauteur. */
    cameraTargetY: 360,
    /** Longueur du Canadair à l'écran, en px du plan de jeu. */
    planeLengthPx: 200,
    /** Densité de pixels maximale (performance). */
    maxPixelRatio: 2,
    shadowMapSize: 1024,
    /** Profondeur du décor derrière le plan de jeu (m). */
    backDepth: 260,
    /** Arbres de décor par 100 m de forêt. */
    decorTreesPer100m: 55,
    /** Écart entre l'ailier et le joueur, vers le fond (m). */
    wingmanDepth: -18,
  },

  /** Effets visuels. */
  effects: {
    smokePerS: 4,
    embersPerS: 6,
    steamCount: 14,
    sprayPerS: 60,
    splashCount: 8,
    propellerSpinPerS: 40,
    flameFlickerSpeed: 9,
  },

  /** Sons générés par le code. Volumes de 0 à 1. */
  audio: {
    master: 0.8,
    engine: 0.12,
    engineBaseHz: 62,
    engineSpeedHz: 38,
    engineLoadDropHz: 12,
    scoop: 0.35,
    drop: 0.4,
    crackle: 0.25,
    crackleRate: 18,
    hiss: 0.18,
    hissMinGapMs: 120,
    effects: 0.35,
  },
};
