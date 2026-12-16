// Scène 3D : rendu, caméra, lumières, ciel, terrain, avions, paras instanciés,
// repères (regroupement, contour de ZMT, plan) et touche du terrain (vy d'origine).
// La scène lit etat.res, etat.reglages, etat.terrain, etat.zone ; elle ne calcule rien.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { etat, emettre } from "../etat.js";
import { creerA400M } from "./a400m.js";
import { creerCiel } from "./ciel.js";
import { creerTerrain } from "./terrain3d.js";
import { geometriePara, geometrieVoile } from "./paras.js";
import { textureCanvas } from "./outils.js";
import { appliquerMaquettes } from "./autresAvions.js";

/** Nombre maximal d'instances de paras (8 avions × 116). */
const MAX_INSTANCES = 928;

/** Étiquette (sprite) sur fond sombre, taille constante à l'écran [R]. */
function etiquette(texte) {
  const materiau = new THREE.SpriteMaterial({
    map: textureCanvas(512, 96, (ctx, l) => {
      ctx.font = '600 46px "Segoe UI",system-ui,sans-serif';
      const m = ctx.measureText(texte).width + 40;
      ctx.fillStyle = "rgba(18,25,27,.88)";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect((l - m) / 2, 8, m, 78, 12);
      else ctx.rect((l - m) / 2, 8, m, 78);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(texte, l / 2, 49);
    }),
    sizeAttenuation: false,
    depthTest: false,
    transparent: true,
    fog: false,
  });
  const sprite = new THREE.Sprite(materiau);
  sprite.scale.set(0.22, 0.041, 1);
  sprite.renderOrder = 20;
  sprite.center.set(0.5, -0.1);
  return sprite;
}

/**
 * Crée la scène 3D dans #v (vy d'origine).
 * Si WebGL est indisponible : message d'origine dans #msg et renvoie null.
 * @returns {object|null} API de la scène (voir docs/contrat.md § 4.4)
 */
export function creerScene() {
  const conteneur = document.querySelector("#v");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch {
    document.querySelector("#msg").innerHTML =
      "<span>La 3D n'est pas disponible sur ce navigateur. Les réglages et le bilan fonctionnent.</span>";
    return null;
  }
  const mobile = etat.mobile;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  conteneur.prepend(renderer.domElement);

  const scene3d = new THREE.Scene();
  scene3d.fog = new THREE.FogExp2(0xb3c6ce, 85e-6);

  // Caméra et commandes d'orbite.
  const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 45e3);
  const controles = new OrbitControls(camera, renderer.domElement);
  controles.enableDamping = true;
  controles.enablePan = false;
  controles.minDistance = 3;
  controles.maxDistance = 7e3;
  controles.maxPolarAngle = 1.62;

  // Lumières.
  const hemi = new THREE.HemisphereLight(0xcfe2ee, 0x6b6f4a, 1.5);
  const soleil = new THREE.DirectionalLight(0xfff0d8, 3.1);
  soleil.castShadow = true;
  soleil.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  soleil.shadow.bias = -6e-4;
  soleil.shadow.normalBias = 0.04;
  scene3d.add(hemi, soleil, soleil.target);

  // Ciel et terrain.
  const ciel = creerCiel();
  scene3d.add(ciel.maillage);
  const terrain = creerTerrain(mobile);
  scene3d.add(terrain.groupe);

  // Huit avions : le premier est le modèle, les autres des clones.
  const a400m = creerA400M();
  const avions = [];
  for (let k = 0; k < 8; k++) {
    const groupe = k ? a400m.modele.clone() : a400m.modele;
    scene3d.add(groupe);
    const helices = [];
    groupe.traverse((o) => o.name == "prop" && helices.push(o));
    avions.push({ groupe, helices, corps: groupe.children[0] });
  }
  // Feux de navigation (rouge à gauche, vert à droite), nommés « nav ».
  for (const { groupe } of avions)
    for (const [z, couleur] of [
      [-21.2, 0xff3030],
      [21.2, 0x30ff60],
    ]) {
      const feu = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: couleur }));
      feu.position.set(2.2, 2.2, z);
      feu.name = "nav";
      groupe.add(feu);
    }

  // Paras instanciés : au sol, en marche, voiles, gaines.
  const materiauCouleurs = (options) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...options });
  const instancie = (geom, materiau, ombre = true) => {
    const m = new THREE.InstancedMesh(geom, materiau, MAX_INSTANCES);
    m.frustumCulled = false;
    m.castShadow = ombre;
    m.receiveShadow = true;
    m.count = 0;
    scene3d.add(m);
    return m;
  };
  const instances = {
    sol: instancie(geometriePara(false), materiauCouleurs()),
    mar: instancie(geometriePara(true), materiauCouleurs()),
    voi: instancie(
      geometrieVoile(mobile),
      materiauCouleurs({ side: THREE.DoubleSide, emissive: 0x4a5038, emissiveIntensity: 0.25 }),
    ),
    gai: instancie(
      new THREE.BoxGeometry(0.4, 0.95, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x3f4630, roughness: 1 }),
    ),
  };

  // Pastilles des points de poser (couleur par saut).
  const poser = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    }),
    MAX_INSTANCES,
  );
  poser.frustumCulled = false;
  poser.count = 0;
  poser.renderOrder = 1;
  scene3d.add(poser);

  // Contour de la ZMT et repère d'entrée.
  const groupeZone = new THREE.Group();
  scene3d.add(groupeZone);

  // Repère du point de regroupement : mât, drapeau, anneau, étiquette.
  const repere = new THREE.Group();
  scene3d.add(repere);
  const mat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 9),
    new THREE.MeshStandardMaterial({ color: 0xdddddd }),
  );
  mat.position.y = 4.5;
  const drapeau = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2, 12, 1),
    new THREE.MeshStandardMaterial({
      color: 0xb3203f,
      side: THREE.DoubleSide,
      emissive: 0x8a1530,
      emissiveIntensity: 0.4,
    }),
  );
  drapeau.geometry.translate(1.6, 0, 0);
  drapeau.position.y = 8;
  const anneau = new THREE.Mesh(
    new THREE.RingGeometry(27, 29, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xd8486b,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8,
    }),
  );
  repere.add(mat, drapeau, anneau);
  const etiquetteRegroupement = etiquette("Regroupement");
  etiquetteRegroupement.position.y = 10;
  repere.add(etiquetteRegroupement);

  // Fumigène : 34 sprites à dégradé radial.
  const textureFumee = textureCanvas(64, 64, (ctx) => {
    const d = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    d.addColorStop(0, "rgba(255,255,255,.8)");
    d.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = d;
    ctx.fillRect(0, 0, 64, 64);
  });
  const fumees = [];
  for (let k = 0; k < 34; k++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: textureFumee, color: 0xe0762e, transparent: true, depthWrite: false }),
    );
    scene3d.add(s);
    fumees.push(s);
  }

  let trajectoires = null;
  const materiauLigne = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
  const rayon = new THREE.Raycaster();
  const planSol = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groupePlan = new THREE.Group();

  const scene = {
    renderer,
    scene3d,
    camera,
    controles,
    conteneur,
    soleil,
    hemi,
    ciel,
    terrain,
    a400m,
    avions,
    instances,
    poser,
    groupeZone,
    repere,
    drapeau,
    fumees,
    materiauLigne,
    /** Trajectoires affichées (case #traj). */
    afficherTrajectoires: false,
    /** Une caméra a déjà été posée (transition possible) [ready]. */
    pret: false,
    /** Dernière cible de la caméra [prev]. */
    precedent: null,
    /** Regard lissé de la vue « yeux » [ly]. */
    regardLisse: null,
    /** Point visé lissé de la vue « au sol » [lk]. */
    visee: null,

    /** Reconstruit brouillard, terrain, contour de ZMT et repère d'entrée [rebuild]. */
    reconstruire() {
      scene3d.fog.density = etat.zone ? 2e-4 : 85e-6;
      terrain.construire(etat.reglages, etat.terrain);
      const ter = etat.terrain.ter;
      groupeZone.clear();
      const blanc = new THREE.MeshBasicMaterial({
        color: 0xf3efe2,
        transparent: true,
        opacity: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        depthWrite: false,
      });
      // Bande posée sur le relief.
      const bande = (x, c, l, h, materiau = blanc, dessus = 0.06) => {
        const geom = new THREE.PlaneGeometry(l, h, Math.max(1, Math.ceil(l / 25)), Math.max(1, Math.ceil(h / 25))).rotateX(
          -Math.PI / 2,
        );
        const pos = geom.attributes.position;
        for (let k = 0; k < pos.count; k++)
          pos.setY(k, ter(x + pos.getX(k), c + pos.getZ(k)) + dessus + (etat.zone ? 0.25 : 0));
        const m = new THREE.Mesh(geom, materiau);
        m.position.set(x, 0, c);
        groupeZone.add(m);
      };
      const { zL, zW } = etat.reglages;
      bande(0, -zW / 2, zL, 3);
      bande(0, zW / 2, zL, 3);
      bande(-zL / 2, 0, 3, zW);
      bande(zL / 2, 0, 3, zW);
      // Flèche d'entrée orange.
      const orange = new THREE.MeshBasicMaterial({
        color: 0xff7a1f,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      });
      for (const [dx, c, l, h] of [
        [0, 0, 26, 5],
        [-9, 0, 5, 22],
      ])
        bande(-zL / 2 + 70 + dx, c, l, h, orange, 0.1);
      const entree = etiquette("Entrée de ZMT");
      entree.position.set(-zL / 2, ter(-zL / 2, 0) + 6, 0);
      groupeZone.add(entree);
    },

    /**
     * Met à jour le repère de regroupement, les couleurs des posers et les trajectoires [data].
     * @param {((saut: object) => string)|null} couleurPara couleur d'un saut si le plan est actif
     */
    majDonnees(couleurPara) {
      const res = etat.res;
      if (!res) return;
      repere.position.set(res.R.x, etat.terrain.ter(res.R.x, res.R.c), res.R.c);
      const couleur = new THREE.Color();
      res.J.forEach((saut, k) =>
        poser.setColorAt(k, couleur.set(couleurPara ? couleurPara(saut) : saut.ok ? 0x8dffc9 : 0xff8a1c)),
      );
      if (poser.instanceColor) poser.instanceColor.needsUpdate = true;
      if (trajectoires) {
        scene3d.remove(trajectoires);
        trajectoires.geometry.dispose();
        trajectoires = null;
      }
      if (scene.afficherTrajectoires) {
        // Au plus 120 trajectoires, segments entre points enregistrés tous les 0,2 s.
        const points = [];
        const pas = Math.ceil(res.N / 120);
        for (let i = 0; i < res.N; i += pas) {
          const rec = res.J[i].rec;
          for (let d = 0; d + 5 < rec.length; d += 3)
            points.push(rec[d], rec[d + 1], rec[d + 2], rec[d + 3], rec[d + 4], rec[d + 5]);
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
        trajectoires = new THREE.LineSegments(geom, materiauLigne);
        trajectoires.frustumCulled = false;
        scene3d.add(trajectoires);
      }
    },

    /** Passe la scène en ambiance de nuit (true) ou de jour (false) [night]. */
    nuit(b) {
      ciel.uniformes.n.value = b ? 1 : 0;
      scene3d.fog.color.set(b ? 0x0b1118 : 0xb3c6ce);
      hemi.intensity = b ? 0.28 : 1.5;
      hemi.color.set(b ? 0x8fa8d0 : 0xcfe2ee);
      soleil.intensity = b ? 0.5 : 3.1;
      soleil.color.set(b ? 0xb9cdf0 : 0xfff0d8);
      a400m.soute.emissiveIntensity = b ? 1.6 : 0.5;
      renderer.toneMappingExposure = b ? 1.5 : 1;
    },

    /** Ajuste le rendu et la caméra à la taille de #v [rs]. */
    redimensionner() {
      const l = conteneur.clientWidth,
        h = conteneur.clientHeight;
      if (!l || !h) return;
      renderer.setSize(l, h, false);
      camera.aspect = l / h;
      camera.updateProjectionMatrix();
    },

    /**
     * Affiche les éléments du plan : mâts de regroupement, itinéraires, objectif, colis [plan].
     * Appelé avec PR nul : efface et réaffiche le repère de regroupement des réglages.
     */
    afficherPlan(PR, arrivees, objectif, unites, couleur, nom, colis) {
      groupePlan.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.isSprite) o.material.map?.dispose();
      });
      groupePlan.clear();
      repere.visible = !PR;
      if (!PR) return;
      const ter = etat.terrain.ter;
      const materiauMat = new THREE.MeshStandardMaterial({ color: 0xdddddd });
      // Mât avec fanion, anneau et étiquette.
      const mat = (x, c, teinte, texte, hauteur) => {
        const g = new THREE.Group();
        g.position.set(x, ter(x, c), c);
        const fut = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, hauteur), materiauMat);
        fut.position.y = hauteur / 2;
        const fanion = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.6, 0.1), new THREE.MeshBasicMaterial({ color: teinte }));
        fanion.position.set(2.2, hauteur - 1.3, 0);
        const cercle = new THREE.Mesh(
          new THREE.RingGeometry(20, 24, 48).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: teinte, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }),
        );
        cercle.position.y = 0.6;
        cercle.renderOrder = 3;
        const e = etiquette(texte);
        e.position.y = hauteur + 1;
        g.add(fut, fanion, cercle, e);
        groupePlan.add(g);
      };
      for (const u of unites || [])
        if (PR[u]) {
          mat(PR[u].x, PR[u].c, couleur(u), nom(u), 10);
          // Itinéraire en ruban de 8 m de large, 1,5 m au-dessus du sol.
          const L = arrivees?.[u]?.L || [];
          if (L.length > 1) {
            const sommets = [];
            for (let k = 1; k < L.length; k++) {
              const a = L[k - 1],
                b = L[k];
              const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
              const nx = (-(b[1] - a[1]) / d) * 4,
                nz = ((b[0] - a[0]) / d) * 4;
              const pa = [a[0], ter(...a) + 1.5, a[1]],
                pb = [b[0], ter(...b) + 1.5, b[1]];
              sommets.push(
                pa[0] + nx, pa[1], pa[2] + nz,
                pb[0] + nx, pb[1], pb[2] + nz,
                pa[0] - nx, pa[1], pa[2] - nz,
                pb[0] + nx, pb[1], pb[2] + nz,
                pb[0] - nx, pb[1], pb[2] - nz,
                pa[0] - nx, pa[1], pa[2] - nz,
              );
            }
            const geom = new THREE.BufferGeometry();
            geom.setAttribute("position", new THREE.Float32BufferAttribute(sommets, 3));
            const ruban = new THREE.Mesh(
              geom,
              new THREE.MeshBasicMaterial({
                color: couleur(u),
                transparent: true,
                opacity: 0.75,
                side: THREE.DoubleSide,
                depthWrite: false,
                depthTest: false,
              }),
            );
            ruban.renderOrder = 2;
            ruban.frustumCulled = false;
            groupePlan.add(ruban);
          }
        }
      if (objectif) mat(objectif.x, objectif.c, "#ff4d4d", "Objectif", 16);
      for (const colisUn of colis || [])
        if (!colisUn.absent) {
          const boite = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), new THREE.MeshStandardMaterial({ color: 0xc9a227 }));
          boite.position.set(colisUn.x, ter(colisUn.x, colisUn.c2) + 0.8, colisUn.c2);
          groupePlan.add(boite);
        }
    },

    /**
     * Affiche l'A400M ou une maquette C-130/C-160 pour chaque avion.
     * @param {(string|null)[]} ids identifiant de maquette par avion (null = A400M)
     */
    appliquerMaquettes(ids) {
      appliquerMaquettes(avions, ids);
    },
  };

  new ResizeObserver(() => scene.redimensionner()).observe(conteneur);
  scene3d.add(groupePlan);
  scene.redimensionner();

  // Touche du terrain pendant un placement : pointeur immobile (≤ 8 px).
  let depart = null;
  renderer.domElement.addEventListener("pointerdown", (e) => (depart = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!etat.placement || !depart || Math.hypot(e.clientX - depart[0], e.clientY - depart[1]) > 8) return;
    const r = renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector3();
    rayon.setFromCamera(
      new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      camera,
    );
    planSol.constant = -etat.terrain.ter(0, 0);
    if (rayon.ray.intersectPlane(planSol, point)) emettre("terrainTouche", { x: point.x, c: point.z });
  });

  return scene;
}
