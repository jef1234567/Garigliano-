// Terrain 3D : sol du terrain école (texture dessinée), relief photo des zones
// réelles, fond lointain, collines d'horizon, arbres et maisons instanciés.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { creerAleatoire } from "../calcul/aleatoire.js";
import { altitudeZone } from "../terrain/echantillon.js";
import { colorer, placer } from "./outils.js";

/** Côté du sol du terrain école, en mètres (FU d'origine). */
export const TAILLE_SOL = 12e3;

// Bruit de valeur GLSL commun aux deux matériaux de sol.
const BRUIT_GLSL =
  "float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}";

/** Géométrie fusionnée d'un arbre : tronc et trois houppiers bosselés (graine 4) [Ly]. */
function geometrieArbre() {
  const alea = creerAleatoire(4);
  const parts = [colorer(placer(new THREE.CylinderGeometry(0.18, 0.3, 4, 5, 1, true), 0, 2, 0), "#4b4033")];
  for (const [x, y, z, r] of [
    [0, 6.6, 0, 3.1],
    [1.3, 5, 0.6, 2],
    [-1.1, 5.3, -0.9, 2.1],
  ]) {
    const geom = new THREE.IcosahedronGeometry(r, r > 3 ? 1 : 0);
    const pos = geom.attributes.position;
    // Même facteur pour les sommets confondus, pour garder un houppier fermé.
    const facteurs = {};
    for (let i = 0; i < pos.count; i++) {
      const cle = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(2)).join();
      const f = (facteurs[cle] ??= 0.82 + alea() * 0.36);
      pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f * 1.12, pos.getZ(i) * f);
    }
    geom.computeVertexNormals();
    const houppier = colorer(placer(geom, x, y, z), "#fff");
    const couleurs = houppier.attributes.color;
    const p = houppier.attributes.position;
    // Plus clair vers le haut.
    for (let i = 0; i < couleurs.count; i++) {
      const s = 0.55 + 0.45 * Math.min(1, Math.max(0, (p.getY(i) - 2.5) / 7));
      couleurs.setXYZ(i, 0.1 * s, 0.165 * s, 0.055 * s);
    }
    parts.push(houppier);
  }
  return mergeGeometries(parts);
}

/**
 * Crée le terrain 3D (Gp d'origine).
 * @param {boolean} leger affichage allégé (mobile) : texture 2048, moins d'arbres, sans ombres d'arbres
 * @returns {{groupe: THREE.Group, construire: (reglages: object, terrain: object) => void,
 *   alleger: () => void, lointain: THREE.Mesh, collines: THREE.Mesh}}
 */
export function creerTerrain(leger) {
  const taille = leger ? 2048 : 4096;
  const canevas = document.createElement("canvas");
  canevas.width = canevas.height = taille;
  const ctx = canevas.getContext("2d");
  const texture = new THREE.CanvasTexture(canevas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  // Sol du terrain école : texture dessinée et grain procédural.
  const matSol = new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
  matSol.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vG;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvG=position.xy;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vG;" + BRUIT_GLSL)
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n{float d=length(vViewPosition);float a=nn(vG*.03)*.5+nn(vG*.11)*.3+nn(vG*.45)*.2;float b=mix(nn(vG*2.2)*.5+nn(vG*9.)*.5,.5,smoothstep(40.,320.,d));diffuseColor.rgb*=.62+.5*a+.5*(b-.5)+.12;}",
      );
  };
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(TAILLE_SOL, TAILLE_SOL), matSol);
  sol.rotation.x = -Math.PI / 2;
  sol.receiveShadow = true;

  // Fond lointain.
  const lointain = new THREE.Mesh(new THREE.CircleGeometry(4e4, 48), new THREE.MeshStandardMaterial({ color: 0x5c6b3d, roughness: 1 }));
  lointain.rotation.x = -Math.PI / 2;
  lointain.position.y = -30;

  // Anneau de collines d'horizon (graine 9).
  const geomCollines = new THREE.BufferGeometry();
  {
    const alea = creerAleatoire(9);
    const sommets = [];
    const indices = [];
    const n = 160;
    const phases = [alea() * 6, alea() * 6, alea() * 6];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const h = 230 + 120 * Math.sin(a * 3 + phases[0]) + 70 * Math.sin(a * 7 + phases[1]) + 34 * Math.sin(a * 17 + phases[2]);
      for (const [r, y] of [
        [7600, -5],
        [9300, Math.max(60, h)],
        [12500, -5],
      ])
        sommets.push(Math.cos(a) * r, y, Math.sin(a) * r);
      if (i)
        for (const k of [0, 1]) {
          const o = i * 3 + k;
          indices.push(o - 3, o, o + 1, o - 3, o + 1, o - 2);
        }
    }
    geomCollines.setAttribute("position", new THREE.Float32BufferAttribute(sommets, 3));
    geomCollines.setIndex(indices);
    geomCollines.computeVertexNormals();
  }
  const collines = new THREE.Mesh(geomCollines, new THREE.MeshStandardMaterial({ color: 0x50603f, roughness: 1, side: THREE.DoubleSide }));

  // Arbres instanciés.
  const maxArbres = leger ? 1800 : 6200;
  const arbres = new THREE.InstancedMesh(geometrieArbre(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: false }), maxArbres);
  arbres.castShadow = !leger;
  arbres.frustumCulled = false;

  // Maisons du village (terrain école).
  const geomMaison = mergeGeometries([
    colorer(placer(new THREE.BoxGeometry(11, 4, 8), 0, 2, 0), "#d6cbb4"),
    colorer(placer(new THREE.ConeGeometry(8.3, 3.6, 4, 1), 0, 5.8, 0, 0, Math.PI / 4), "#8a4f38"),
  ]);
  const maisons = new THREE.InstancedMesh(geomMaison, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), 46);
  maisons.castShadow = true;
  maisons.frustumCulled = false;

  let nbArbres = 0;
  let allege = false;
  /** Passe en affichage allégé : moitié des arbres, sans ombres. */
  const alleger = () => {
    allege = true;
    arbres.count = nbArbres >> 1;
    arbres.castShadow = false;
  };

  const groupe = new THREE.Group();
  groupe.add(sol, lointain, collines, arbres, maisons);

  const teintesChamps = ["#7f8f4e", "#8d9a55", "#a59a5c", "#b7a566", "#6f8547", "#87784f", "#78904f", "#998f57", "#6a7f45"];

  /** Dessine la texture du terrain école : parcelles, bois, routes, ZMT (graine 21). */
  function dessinerEcole(reglages, terrain) {
    const alea = creerAleatoire(21);
    const e = taille / TAILLE_SOL;
    const L = reglages.zL;
    const W = reglages.zW;
    const px = (v) => (v + TAILLE_SOL / 2) * e;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#7b8a4c";
    ctx.fillRect(0, 0, taille, taille);

    // Parcelles cultivées, légèrement tournées.
    ctx.save();
    ctx.translate(taille / 2, taille / 2);
    ctx.rotate(0.23);
    for (let x = -9e3; x < 9e3; ) {
      const l = 170 + alea() * 330;
      for (let y = -9e3; y < 9e3; ) {
        const h = 140 + alea() * 380;
        ctx.fillStyle = teintesChamps[(alea() * teintesChamps.length) | 0];
        ctx.fillRect(x * e, y * e, l * e, h * e);
        ctx.strokeStyle = "rgba(40,55,25,.45)";
        ctx.lineWidth = 2.5 * e;
        ctx.strokeRect(x * e, y * e, l * e, h * e);
        if (alea() < 0.5) {
          // Sillons.
          ctx.strokeStyle = "rgba(60,50,25,.10)";
          ctx.lineWidth = 1.4 * e;
          ctx.beginPath();
          const vertical = alea() < 0.5;
          for (let k = 4; k < (vertical ? l : h); k += 7)
            if (vertical) {
              ctx.moveTo((x + k) * e, y * e);
              ctx.lineTo((x + k) * e, (y + h) * e);
            } else {
              ctx.moveTo(x * e, (y + k) * e);
              ctx.lineTo((x + l) * e, (y + k) * e);
            }
          ctx.stroke();
        }
        y += h;
      }
      x += l;
    }
    ctx.restore();

    // Bois : taches (blobs) et lisières (strips), semés de houppiers.
    const { blobs, strips } = terrain;
    const verts = ["#2c3b1d", "#465a2e", "#3a4d26", "#526535", "#334422"];
    const semer = (x0, c0, tirer, n) => {
      for (let k = 0; k < n; k++) {
        const [dx, dc] = tirer();
        ctx.fillStyle = verts[(alea() * 5) | 0];
        ctx.beginPath();
        ctx.arc(px(x0 + dx), px(c0 + dc), (3 + alea() * 4.5) * e, 0, 7);
        ctx.fill();
      }
    };
    for (const [x0, c0, r, phase] of blobs) {
      ctx.fillStyle = "#3a4a27";
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const a = (k / 28) * 6.2832;
        const rr = r * (1 + 0.22 * Math.sin(a * 3 + phase) + 0.1 * Math.sin(a * 5 + 2 * phase));
        ctx.lineTo(px(x0 + Math.cos(a) * rr), px(c0 + Math.sin(a) * rr));
      }
      ctx.fill();
      semer(
        x0,
        c0,
        () => {
          const a = alea() * 6.283;
          const d = Math.sqrt(alea()) * r * 1.05;
          return [Math.cos(a) * d, Math.sin(a) * d];
        },
        (r * r * 3.1) / 60,
      );
    }
    for (const [x0, c0, long, prof] of strips) {
      ctx.fillStyle = "#3a4a27";
      ctx.fillRect(px(x0), px(c0), long * e, prof * e);
      semer(x0, c0, () => [alea() * long, alea() * prof], Math.abs(long * prof) / 45);
    }

    // Routes.
    ctx.strokeStyle = "#b9b09a";
    ctx.lineWidth = 7 * e;
    const route = W / 2 + 330;
    ctx.beginPath();
    ctx.moveTo(0, px(route + 260));
    ctx.bezierCurveTo(taille * 0.3, px(route - 60), taille * 0.62, px(route + 150), taille, px(route - 90));
    ctx.stroke();
    ctx.lineWidth = 5 * e;
    ctx.beginPath();
    ctx.moveTo(px(-L / 2 - 420), 0);
    ctx.lineTo(px(-L / 2 - 300), taille);
    ctx.stroke();

    // Zone de mise à terre : prairie fauchée et taches.
    ctx.fillStyle = "#8c9b57";
    ctx.fillRect(px(-L / 2 - 25), px(-W / 2 - 25), (L + 50) * e, (W + 50) * e);
    ctx.fillStyle = "rgba(150,158,90,.35)";
    for (let k = 0; k < 70; k++) {
      ctx.beginPath();
      ctx.ellipse(px((alea() - 0.5) * L), px((alea() - 0.5) * W), (20 + alea() * 90) * e, (10 + alea() * 35) * e, alea() * 3, 0, 7);
      ctx.fill();
    }
    texture.needsUpdate = true;
  }

  // Relief photo des zones réelles : grain de près, lisière sombre sur les bords.
  const matRelief = new THREE.MeshStandardMaterial({ roughness: 1, color: new THREE.Color(1.55, 1.55, 1.5) });
  matRelief.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vG;varying vec2 vB;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvG=position.xz;vB=uv;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vG;varying vec2 vB;" + BRUIT_GLSL)
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n{float d=length(vViewPosition);float b=nn(vG*.45)*.3+nn(vG*2.2)*.35+nn(vG*9.)*.35;diffuseColor.rgb*=1.+(b-.5)*.75*(1.-smoothstep(60.,420.,d));vec2 e=min(vB,1.-vB);diffuseColor.rgb=mix(vec3(.125,.155,.07),diffuseColor.rgb,smoothstep(0.,.06,min(e.x,e.y)));}",
      );
  };
  const relief = new THREE.Mesh(new THREE.BufferGeometry(), matRelief);
  relief.receiveShadow = true;
  relief.visible = false;
  groupe.add(relief);

  let texturePhoto = null;
  let zonePhoto = null;

  /** Construit le maillage du relief de la zone réelle (grille 111 × 111) drapé de la photo. */
  function construireRelief(reglages, terrain) {
    const zone = terrain.z;
    const n = 110;
    const sommets = [];
    const uv = [];
    const indices = [];
    if (zonePhoto != zone) {
      texturePhoto?.dispose();
      texturePhoto = new THREE.Texture(zone.im);
      texturePhoto.colorSpace = THREE.SRGBColorSpace;
      texturePhoto.anisotropy = 8;
      texturePhoto.needsUpdate = true;
      matRelief.map = texturePhoto;
      matRelief.needsUpdate = true;
      zonePhoto = zone;
    }
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const E = ((j / n) * 2 - 1) * zone.hx;
        const N = (1 - (i / n) * 2) * zone.hy;
        const [x, c] = terrain.F.loc(E, N);
        // Bord abaissé de 30 m pour fondre le relief dans le fond lointain.
        const bord = Math.min(j, n - j, i, n - i) / n;
        const m = Math.min(1, bord / 0.06);
        sommets.push(x, (altitudeZone(zone, E, N) - terrain.ref) * m - 30 * (1 - m), c);
        uv.push(j / n, 1 - i / n);
        if (i && j) {
          const o = i * (n + 1) + j;
          indices.push(o - n - 2, o - 1, o - n - 1, o - n - 1, o - 1, o);
        }
      }
    const geom = relief.geometry;
    geom.setAttribute("position", new THREE.Float32BufferAttribute(sommets, 3));
    geom.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
  }

  /**
   * (Re)construit le terrain pour des réglages et une interface terrain
   * (`etat.terrain` : { z, F, ref, ter, bois, blobs?, strips? }) [build].
   */
  function construire(reglages, terrain) {
    const reel = !!terrain.z;
    const L = reglages.zL;
    const W = reglages.zW;
    sol.visible = !reel;
    relief.visible = reel;
    maisons.visible = !reel;
    if (reel) construireRelief(reglages, terrain);
    else dessinerEcole(reglages, terrain);
    lointain.material.color.set(reel ? 0x5f6a45 : 0x5c6b3d);

    // Arbres placés là où le terrain est boisé (graine 5).
    const alea = creerAleatoire(5);
    const matrice = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const haut = new THREE.Vector3(0, 1, 0);
    const position = new THREE.Vector3();
    const echelle = new THREE.Vector3();
    const couleur = new THREE.Color();
    let k = 0;
    const planter = (x, c) => {
      if (k >= maxArbres || !terrain.bois(x, c)) return;
      if (reel) {
        const [E, N] = terrain.F.en(x, c);
        if (Math.abs(E) > 2300 || Math.abs(N) > 2300) return;
      }
      const t = (reel ? 1.35 : 0.8) + alea() * 0.75;
      matrice.compose(
        position.set(x, terrain.ter(x, c) - 0.4, c),
        rotation.setFromAxisAngle(haut, alea() * 6.28),
        echelle.set(t, t * (0.85 + alea() * 0.4), t),
      );
      arbres.setMatrixAt(k, matrice);
      const v = 0.75 + alea() * 0.6;
      arbres.setColorAt(k++, couleur.setRGB(v * (0.9 + alea() * 0.35), v, v * 0.85).multiplyScalar(reel ? 0.55 : 1));
    };
    // Trois couronnes autour de la ZMT : [marge, part du maximum, essais].
    for (const [marge, part, essais] of [
      [170, 0.6, maxArbres * 14],
      [420, 0.85, maxArbres * 10],
      [2600, 1, maxArbres * 8],
    ])
      for (let i = 0; i < essais && k < maxArbres * part; i++) {
        const x = (alea() * 2 - 1) * (L / 2 + marge);
        const c = (alea() * 2 - 1) * (W / 2 + marge);
        planter(x, c);
      }
    nbArbres = k;
    arbres.count = allege ? k >> 1 : k;
    arbres.instanceMatrix.needsUpdate = true;
    if (arbres.instanceColor) arbres.instanceColor.needsUpdate = true;

    // Village au bout de la route (terrain école).
    if (!reel) {
      const route = W / 2 + 330;
      for (let i = 0; i < 46; i++) {
        const x = -L / 2 - 370 + (alea() - 0.5) * 420;
        const c = route + 60 + (alea() - 0.5) * 320;
        matrice.compose(position.set(x, 0, c), rotation.setFromAxisAngle(haut, alea() < 0.6 ? 0.2 : 1.77), echelle.setScalar(0.8 + alea() * 0.5));
        maisons.setMatrixAt(i, matrice);
      }
      maisons.instanceMatrix.needsUpdate = true;
    }
  }

  return { groupe, construire, alleger, lointain, collines };
}
