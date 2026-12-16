// Maquette 3D de l'A400M : géométrie compressée, textures photo, soute éclairée.
import * as THREE from "three";
import { base64GzVersTampon, textureCanvas } from "./outils.js";
import geometrieB64 from "../donnees/a400m_geometrie.gz.txt?raw";
import texFinBottom from "../donnees/a400m_tex_fin_bottom.txt?raw";
import texFinSide from "../donnees/a400m_tex_fin_side.txt?raw";
import texFinTop from "../donnees/a400m_tex_fin_top.txt?raw";
import texFusBottom from "../donnees/a400m_tex_fus_bottom.txt?raw";
import texFusSide from "../donnees/a400m_tex_fus_side.txt?raw";
import texFusTop from "../donnees/a400m_tex_fus_top.txt?raw";
import texNac0Bottom from "../donnees/a400m_tex_nac0_bottom.txt?raw";
import texNac0Side from "../donnees/a400m_tex_nac0_side.txt?raw";
import texNac0Top from "../donnees/a400m_tex_nac0_top.txt?raw";
import texNac1Bottom from "../donnees/a400m_tex_nac1_bottom.txt?raw";
import texNac1Side from "../donnees/a400m_tex_nac1_side.txt?raw";
import texNac1Top from "../donnees/a400m_tex_nac1_top.txt?raw";
import texWingBottom from "../donnees/a400m_tex_wing_bottom.txt?raw";
import texWingTop from "../donnees/a400m_tex_wing_top.txt?raw";

/**
 * Géométrie de l'A400M (wi d'origine) : facteur de quantification Q, table des
 * maillages dans le tampon binaire (meta), inscriptions plaquées (decals) et
 * tampon binaire en base64 (b64).
 */
export const GEOMETRIE_A400M = {
  Q: 1300,
  meta: [
    { n: "fus_top", nv: 5899, ni: 30402, p: 0, nn: 35396, u: 53096, i: 76692 },
    { n: "fus_side", nv: 9030, ni: 45864, p: 137496, nn: 191676, u: 218768, i: 254888 },
    { n: "fus_bottom", nv: 5659, ni: 29826, p: 346616, nn: 380572, u: 397552, i: 420188 },
    { n: "wing_side", nv: 348, ni: 1296, p: 479840, nn: 481928, u: 482972, i: 484364 },
    { n: "fin_top", nv: 328, ni: 1356, p: 486956, nn: 488924, u: 489908, i: 491220 },
    { n: "fin_bottom", nv: 293, ni: 1302, p: 493932, nn: 495692, u: 496572, i: 497744 },
    { n: "fin_side", nv: 1978, ni: 9798, p: 500348, nn: 512216, u: 518152, i: 526064 },
    { n: "nac1_top", nv: 968, ni: 3744, p: 545660, nn: 551468, u: 554372, i: 558244 },
    { n: "nac1_side", nv: 2018, ni: 9396, p: 565732, nn: 577840, u: 583896, i: 591968 },
    { n: "nac1_bottom", nv: 805, ni: 3480, p: 610760, nn: 615592, u: 618008, i: 621228 },
    { n: "nac0_top", nv: 976, ni: 3744, p: 628188, nn: 634044, u: 636972, i: 640876 },
    { n: "nac0_side", nv: 2018, ni: 9396, p: 648364, nn: 660472, u: 666528, i: 674600 },
    { n: "nac0_bottom", nv: 807, ni: 3480, p: 693392, nn: 698236, u: 700660, i: 703888 },
    { n: "wing_top", nv: 6624, ni: 27390, p: 710848, nn: 750592, u: 770464, i: 796960 },
    { n: "wing_bottom", nv: 4931, ni: 23406, p: 851740, nn: 881328, u: 896124, i: 915848 },
    { n: "propO0B", nv: 3151, ni: 11376, p: 962660, nn: 981568, c: 991024, i: 1000480 },
    { n: "divers", nv: 23986, ni: 42714, p: 1023232, nn: 1167148, c: 1239108, i: 1311068 },
    { n: "propO0S", nv: 114, ni: 570, p: 1396496, nn: 1397180, c: 1397524, i: 1397868 },
    { n: "propI0B", nv: 3151, ni: 11376, p: 1399008, nn: 1417916, c: 1427372, i: 1436828 },
    { n: "propI0S", nv: 111, ni: 558, p: 1459580, nn: 1460248, c: 1460584, i: 1460920 },
    { n: "propI1B", nv: 3158, ni: 11376, p: 1462036, nn: 1480984, c: 1490460, i: 1499936 },
    { n: "propI1S", nv: 109, ni: 552, p: 1522688, nn: 1523344, c: 1523672, i: 1524e3 },
    { n: "propO1B", nv: 3168, ni: 11376, p: 1525104, nn: 1544112, c: 1553616, i: 1563120 },
    { n: "propO1S", nv: 114, ni: 570, p: 1585872, nn: 1586556, c: 1586900, i: 1587244 },
  ],
  decals: {
    txtL: {
      nz: 40,
      ny: 4,
      p: [
        2.536, 4.62, 17, 2.556, 4.62, 16.869, 2.576, 4.62, 16.738, 2.594, 4.62, 16.608, 2.614, 4.62, 16.477,
        2.632, 4.62, 16.346, 2.637, 4.62, 16.215, 2.639, 4.62, 16.085, 2.639, 4.62, 15.954, 2.64, 4.62,
        15.823, 2.64, 4.62, 15.692, 2.641, 4.62, 15.562, 2.641, 4.62, 15.431, 2.642, 4.62, 15.3, 2.642, 4.62,
        15.169, 2.643, 4.62, 15.038, 2.644, 4.62, 14.908, 2.645, 4.62, 14.777, 2.645, 4.62, 14.646, 2.646,
        4.62, 14.515, 2.646, 4.62, 14.385, 2.647, 4.62, 14.254, 2.647, 4.62, 14.123, 2.648, 4.62, 13.992,
        2.648, 4.62, 13.862, 2.648, 4.62, 13.731, 2.649, 4.62, 13.6, 2.649, 4.62, 13.469, 2.65, 4.62, 13.338,
        2.65, 4.62, 13.208, 2.65, 4.62, 13.077, 2.65, 4.62, 12.946, 2.65, 4.62, 12.815, 2.651, 4.62, 12.685,
        2.651, 4.62, 12.554, 2.651, 4.62, 12.423, 2.651, 4.62, 12.292, 2.652, 4.62, 12.162, 2.652, 4.62,
        12.031, 2.653, 4.62, 11.9, 2.482, 4.747, 17, 2.5, 4.747, 16.869, 2.521, 4.747, 16.738, 2.539, 4.747,
        16.608, 2.559, 4.747, 16.477, 2.575, 4.747, 16.346, 2.582, 4.747, 16.215, 2.585, 4.747, 16.085, 2.585,
        4.747, 15.954, 2.585, 4.747, 15.823, 2.586, 4.747, 15.692, 2.587, 4.747, 15.562, 2.587, 4.747, 15.431,
        2.588, 4.747, 15.3, 2.589, 4.747, 15.169, 2.59, 4.747, 15.038, 2.591, 4.747, 14.908, 2.592, 4.747,
        14.777, 2.593, 4.747, 14.646, 2.594, 4.747, 14.515, 2.595, 4.747, 14.385, 2.595, 4.747, 14.254, 2.596,
        4.747, 14.123, 2.596, 4.747, 13.992, 2.596, 4.747, 13.862, 2.597, 4.747, 13.731, 2.597, 4.747, 13.6,
        2.598, 4.747, 13.469, 2.598, 4.747, 13.338, 2.598, 4.747, 13.208, 2.599, 4.747, 13.077, 2.599, 4.747,
        12.946, 2.6, 4.747, 12.815, 2.6, 4.747, 12.685, 2.6, 4.747, 12.554, 2.6, 4.747, 12.423, 2.601, 4.747,
        12.292, 2.601, 4.747, 12.162, 2.602, 4.747, 12.031, 2.602, 4.747, 11.9, 2.416, 4.873, 17, 2.437,
        4.873, 16.869, 2.457, 4.873, 16.738, 2.475, 4.873, 16.608, 2.495, 4.873, 16.477, 2.51, 4.873, 16.346,
        2.518, 4.873, 16.215, 2.521, 4.873, 16.085, 2.522, 4.873, 15.954, 2.523, 4.873, 15.823, 2.524, 4.873,
        15.692, 2.524, 4.873, 15.562, 2.525, 4.873, 15.431, 2.526, 4.873, 15.3, 2.527, 4.873, 15.169, 2.529,
        4.873, 15.038, 2.53, 4.873, 14.908, 2.531, 4.873, 14.777, 2.532, 4.873, 14.646, 2.533, 4.873, 14.515,
        2.534, 4.873, 14.385, 2.534, 4.873, 14.254, 2.535, 4.873, 14.123, 2.536, 4.873, 13.992, 2.536, 4.873,
        13.862, 2.537, 4.873, 13.731, 2.537, 4.873, 13.6, 2.538, 4.873, 13.469, 2.538, 4.873, 13.338, 2.538,
        4.873, 13.208, 2.539, 4.873, 13.077, 2.539, 4.873, 12.946, 2.54, 4.873, 12.815, 2.541, 4.873, 12.685,
        2.541, 4.873, 12.554, 2.542, 4.873, 12.423, 2.542, 4.873, 12.292, 2.543, 4.873, 12.162, 2.543, 4.873,
        12.031, 2.543, 4.873, 11.9, 2.343, 5, 17, 2.362, 5, 16.869, 2.381, 5, 16.738, 2.399, 5, 16.608, 2.419,
        5, 16.477, 2.435, 5, 16.346, 2.443, 5, 16.215, 2.446, 5, 16.085, 2.447, 5, 15.954, 2.449, 5, 15.823,
        2.45, 5, 15.692, 2.451, 5, 15.562, 2.452, 5, 15.431, 2.454, 5, 15.3, 2.455, 5, 15.169, 2.457, 5,
        15.038, 2.458, 5, 14.908, 2.459, 5, 14.777, 2.461, 5, 14.646, 2.462, 5, 14.515, 2.463, 5, 14.385,
        2.463, 5, 14.254, 2.465, 5, 14.123, 2.465, 5, 13.992, 2.466, 5, 13.862, 2.467, 5, 13.731, 2.467, 5,
        13.6, 2.468, 5, 13.469, 2.468, 5, 13.338, 2.468, 5, 13.208, 2.469, 5, 13.077, 2.469, 5, 12.946, 2.471,
        5, 12.815, 2.471, 5, 12.685, 2.472, 5, 12.554, 2.472, 5, 12.423, 2.473, 5, 12.292, 2.474, 5, 12.162,
        2.474, 5, 12.031, 2.474, 5, 11.9,
      ],
    },
    txtR: {
      nz: 40,
      ny: 4,
      p: [
        -2.653, 4.62, 11.9, -2.652, 4.62, 12.031, -2.652, 4.62, 12.162, -2.652, 4.62, 12.292, -2.651, 4.62,
        12.423, -2.651, 4.62, 12.554, -2.651, 4.62, 12.685, -2.65, 4.62, 12.815, -2.65, 4.62, 12.946, -2.65,
        4.62, 13.077, -2.65, 4.62, 13.208, -2.65, 4.62, 13.338, -2.649, 4.62, 13.469, -2.649, 4.62, 13.6,
        -2.648, 4.62, 13.731, -2.648, 4.62, 13.862, -2.648, 4.62, 13.992, -2.647, 4.62, 14.123, -2.647, 4.62,
        14.254, -2.646, 4.62, 14.385, -2.646, 4.62, 14.515, -2.645, 4.62, 14.646, -2.645, 4.62, 14.777,
        -2.644, 4.62, 14.908, -2.643, 4.62, 15.038, -2.642, 4.62, 15.169, -2.642, 4.62, 15.3, -2.641, 4.62,
        15.431, -2.641, 4.62, 15.562, -2.64, 4.62, 15.692, -2.64, 4.62, 15.823, -2.639, 4.62, 15.954, -2.639,
        4.62, 16.085, -2.637, 4.62, 16.215, -2.632, 4.62, 16.346, -2.614, 4.62, 16.477, -2.594, 4.62, 16.608,
        -2.576, 4.62, 16.738, -2.556, 4.62, 16.869, -2.536, 4.62, 17, -2.602, 4.747, 11.9, -2.602, 4.747,
        12.031, -2.602, 4.747, 12.162, -2.601, 4.747, 12.292, -2.601, 4.747, 12.423, -2.6, 4.747, 12.554,
        -2.6, 4.747, 12.685, -2.6, 4.747, 12.815, -2.599, 4.747, 12.946, -2.599, 4.747, 13.077, -2.598, 4.747,
        13.208, -2.598, 4.747, 13.338, -2.598, 4.747, 13.469, -2.598, 4.747, 13.6, -2.597, 4.747, 13.731,
        -2.597, 4.747, 13.862, -2.596, 4.747, 13.992, -2.596, 4.747, 14.123, -2.595, 4.747, 14.254, -2.595,
        4.747, 14.385, -2.594, 4.747, 14.515, -2.593, 4.747, 14.646, -2.592, 4.747, 14.777, -2.591, 4.747,
        14.908, -2.59, 4.747, 15.038, -2.589, 4.747, 15.169, -2.588, 4.747, 15.3, -2.588, 4.747, 15.431,
        -2.587, 4.747, 15.562, -2.586, 4.747, 15.692, -2.586, 4.747, 15.823, -2.585, 4.747, 15.954, -2.585,
        4.747, 16.085, -2.583, 4.747, 16.215, -2.575, 4.747, 16.346, -2.559, 4.747, 16.477, -2.539, 4.747,
        16.608, -2.521, 4.747, 16.738, -2.5, 4.747, 16.869, -2.482, 4.747, 17, -2.543, 4.873, 11.9, -2.543,
        4.873, 12.031, -2.542, 4.873, 12.162, -2.542, 4.873, 12.292, -2.541, 4.873, 12.423, -2.541, 4.873,
        12.554, -2.541, 4.873, 12.685, -2.54, 4.873, 12.815, -2.539, 4.873, 12.946, -2.539, 4.873, 13.077,
        -2.538, 4.873, 13.208, -2.538, 4.873, 13.338, -2.538, 4.873, 13.469, -2.537, 4.873, 13.6, -2.537,
        4.873, 13.731, -2.536, 4.873, 13.862, -2.536, 4.873, 13.992, -2.535, 4.873, 14.123, -2.534, 4.873,
        14.254, -2.534, 4.873, 14.385, -2.533, 4.873, 14.515, -2.532, 4.873, 14.646, -2.531, 4.873, 14.777,
        -2.53, 4.873, 14.908, -2.529, 4.873, 15.038, -2.527, 4.873, 15.169, -2.526, 4.873, 15.3, -2.525,
        4.873, 15.431, -2.524, 4.873, 15.562, -2.523, 4.873, 15.692, -2.523, 4.873, 15.823, -2.522, 4.873,
        15.954, -2.521, 4.873, 16.085, -2.518, 4.873, 16.215, -2.51, 4.873, 16.346, -2.494, 4.873, 16.477,
        -2.475, 4.873, 16.608, -2.457, 4.873, 16.738, -2.437, 4.873, 16.869, -2.416, 4.873, 17, -2.474, 5,
        11.9, -2.474, 5, 12.031, -2.474, 5, 12.162, -2.473, 5, 12.292, -2.472, 5, 12.423, -2.472, 5, 12.554,
        -2.471, 5, 12.685, -2.471, 5, 12.815, -2.469, 5, 12.946, -2.469, 5, 13.077, -2.468, 5, 13.208, -2.468,
        5, 13.338, -2.468, 5, 13.469, -2.467, 5, 13.6, -2.467, 5, 13.731, -2.466, 5, 13.862, -2.465, 5,
        13.992, -2.465, 5, 14.123, -2.464, 5, 14.254, -2.463, 5, 14.385, -2.462, 5, 14.515, -2.461, 5, 14.646,
        -2.459, 5, 14.777, -2.458, 5, 14.908, -2.457, 5, 15.038, -2.455, 5, 15.169, -2.454, 5, 15.3, -2.452,
        5, 15.431, -2.451, 5, 15.562, -2.45, 5, 15.692, -2.449, 5, 15.823, -2.447, 5, 15.954, -2.446, 5,
        16.085, -2.443, 5, 16.215, -2.435, 5, 16.346, -2.419, 5, 16.477, -2.399, 5, 16.608, -2.381, 5, 16.738,
        -2.362, 5, 16.869, -2.343, 5, 17,
      ],
    },
    cocL: {
      nz: 10,
      ny: 10,
      p: [
        2.808, 3.55, -3.4, 2.807, 3.55, -3.533, 2.805, 3.55, -3.667, 2.803, 3.55, -3.8, 2.8, 3.55, -3.933,
        2.797, 3.55, -4.067, 2.793, 3.55, -4.2, 2.79, 3.55, -4.333, 2.788, 3.55, -4.467, 2.785, 3.55, -4.6,
        2.816, 3.683, -3.4, 2.814, 3.683, -3.533, 2.812, 3.683, -3.667, 2.811, 3.683, -3.8, 2.809, 3.683,
        -3.933, 2.807, 3.683, -4.067, 2.806, 3.683, -4.2, 2.804, 3.683, -4.333, 2.802, 3.683, -4.467, 2.8,
        3.683, -4.6, 2.817, 3.817, -3.4, 2.817, 3.817, -3.533, 2.817, 3.817, -3.667, 2.816, 3.817, -3.8,
        2.816, 3.817, -3.933, 2.815, 3.817, -4.067, 2.813, 3.817, -4.2, 2.812, 3.817, -4.333, 2.81, 3.817,
        -4.467, 2.809, 3.817, -4.6, 2.819, 3.95, -3.4, 2.819, 3.95, -3.533, 2.818, 3.95, -3.667, 2.818, 3.95,
        -3.8, 2.818, 3.95, -3.933, 2.817, 3.95, -4.067, 2.817, 3.95, -4.2, 2.816, 3.95, -4.333, 2.816, 3.95,
        -4.467, 2.816, 3.95, -4.6, 2.82, 4.083, -3.4, 2.82, 4.083, -3.533, 2.82, 4.083, -3.667, 2.82, 4.083,
        -3.8, 2.819, 4.083, -3.933, 2.819, 4.083, -4.067, 2.818, 4.083, -4.2, 2.818, 4.083, -4.333, 2.818,
        4.083, -4.467, 2.817, 4.083, -4.6, 2.817, 4.217, -3.4, 2.817, 4.217, -3.533, 2.818, 4.217, -3.667,
        2.819, 4.217, -3.8, 2.819, 4.217, -3.933, 2.82, 4.217, -4.067, 2.82, 4.217, -4.2, 2.82, 4.217, -4.333,
        2.819, 4.217, -4.467, 2.819, 4.217, -4.6, 2.808, 4.35, -3.4, 2.811, 4.35, -3.533, 2.814, 4.35, -3.667,
        2.816, 4.35, -3.8, 2.817, 4.35, -3.933, 2.817, 4.35, -4.067, 2.818, 4.35, -4.2, 2.818, 4.35, -4.333,
        2.819, 4.35, -4.467, 2.82, 4.35, -4.6, 2.795, 4.483, -3.4, 2.799, 4.483, -3.533, 2.801, 4.483, -3.667,
        2.804, 4.483, -3.8, 2.807, 4.483, -3.933, 2.81, 4.483, -4.067, 2.812, 4.483, -4.2, 2.815, 4.483,
        -4.333, 2.816, 4.483, -4.467, 2.817, 4.483, -4.6, 2.775, 4.617, -3.4, 2.779, 4.617, -3.533, 2.783,
        4.617, -3.667, 2.787, 4.617, -3.8, 2.791, 4.617, -3.933, 2.795, 4.617, -4.067, 2.799, 4.617, -4.2,
        2.802, 4.617, -4.333, 2.804, 4.617, -4.467, 2.807, 4.617, -4.6, 2.745, 4.75, -3.4, 2.751, 4.75,
        -3.533, 2.757, 4.75, -3.667, 2.763, 4.75, -3.8, 2.77, 4.75, -3.933, 2.775, 4.75, -4.067, 2.779, 4.75,
        -4.2, 2.783, 4.75, -4.333, 2.787, 4.75, -4.467, 2.79, 4.75, -4.6,
      ],
    },
    cocR: {
      nz: 10,
      ny: 10,
      p: [
        -2.785, 3.55, -4.6, -2.788, 3.55, -4.467, -2.79, 3.55, -4.333, -2.793, 3.55, -4.2, -2.797, 3.55,
        -4.067, -2.8, 3.55, -3.933, -2.803, 3.55, -3.8, -2.805, 3.55, -3.667, -2.807, 3.55, -3.533, -2.808,
        3.55, -3.4, -2.8, 3.683, -4.6, -2.802, 3.683, -4.467, -2.804, 3.683, -4.333, -2.806, 3.683, -4.2,
        -2.807, 3.683, -4.067, -2.809, 3.683, -3.933, -2.811, 3.683, -3.8, -2.812, 3.683, -3.667, -2.814,
        3.683, -3.533, -2.816, 3.683, -3.4, -2.809, 3.817, -4.6, -2.81, 3.817, -4.467, -2.812, 3.817, -4.333,
        -2.813, 3.817, -4.2, -2.815, 3.817, -4.067, -2.816, 3.817, -3.933, -2.816, 3.817, -3.8, -2.817, 3.817,
        -3.667, -2.817, 3.817, -3.533, -2.817, 3.817, -3.4, -2.816, 3.95, -4.6, -2.816, 3.95, -4.467, -2.816,
        3.95, -4.333, -2.817, 3.95, -4.2, -2.817, 3.95, -4.067, -2.818, 3.95, -3.933, -2.818, 3.95, -3.8,
        -2.818, 3.95, -3.667, -2.819, 3.95, -3.533, -2.819, 3.95, -3.4, -2.817, 4.083, -4.6, -2.818, 4.083,
        -4.467, -2.818, 4.083, -4.333, -2.818, 4.083, -4.2, -2.819, 4.083, -4.067, -2.819, 4.083, -3.933,
        -2.82, 4.083, -3.8, -2.82, 4.083, -3.667, -2.82, 4.083, -3.533, -2.82, 4.083, -3.4, -2.819, 4.217,
        -4.6, -2.819, 4.217, -4.467, -2.82, 4.217, -4.333, -2.82, 4.217, -4.2, -2.82, 4.217, -4.067, -2.819,
        4.217, -3.933, -2.819, 4.217, -3.8, -2.818, 4.217, -3.667, -2.817, 4.217, -3.533, -2.817, 4.217, -3.4,
        -2.82, 4.35, -4.6, -2.819, 4.35, -4.467, -2.818, 4.35, -4.333, -2.818, 4.35, -4.2, -2.817, 4.35,
        -4.067, -2.817, 4.35, -3.933, -2.816, 4.35, -3.8, -2.814, 4.35, -3.667, -2.811, 4.35, -3.533, -2.808,
        4.35, -3.4, -2.817, 4.483, -4.6, -2.816, 4.483, -4.467, -2.815, 4.483, -4.333, -2.812, 4.483, -4.2,
        -2.81, 4.483, -4.067, -2.807, 4.483, -3.933, -2.804, 4.483, -3.8, -2.801, 4.483, -3.667, -2.799,
        4.483, -3.533, -2.795, 4.483, -3.4, -2.807, 4.617, -4.6, -2.804, 4.617, -4.467, -2.802, 4.617, -4.333,
        -2.799, 4.617, -4.2, -2.795, 4.617, -4.067, -2.791, 4.617, -3.933, -2.787, 4.617, -3.8, -2.783, 4.617,
        -3.667, -2.779, 4.617, -3.533, -2.775, 4.617, -3.4, -2.79, 4.75, -4.6, -2.787, 4.75, -4.467, -2.783,
        4.75, -4.333, -2.779, 4.75, -4.2, -2.775, 4.75, -4.067, -2.77, 4.75, -3.933, -2.763, 4.75, -3.8,
        -2.757, 4.75, -3.667, -2.751, 4.75, -3.533, -2.745, 4.75, -3.4,
      ],
    },
  },
  b64: geometrieB64,
};

/** Textures photo de l'A400M en data URL, par maillage (ip d'origine). */
export const TEXTURES_A400M = {
  fin_bottom: texFinBottom,
  fin_side: texFinSide,
  fin_top: texFinTop,
  fus_bottom: texFusBottom,
  fus_side: texFusSide,
  fus_top: texFusTop,
  nac0_bottom: texNac0Bottom,
  nac0_side: texNac0Side,
  nac0_top: texNac0Top,
  nac1_bottom: texNac1Bottom,
  nac1_side: texNac1Side,
  nac1_top: texNac1Top,
  wing_bottom: texWingBottom,
  wing_top: texWingTop,
};

/** Remplace les morceaux de shader pour passer la position locale vO au fragment. */
function injecter(shader, debutSommet, finFragment) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vO;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + debutSommet);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vO;")
    .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n" + finFragment);
}

/**
 * Construit la maquette A400M (gp d'origine).
 * Le `modele` a un seul enfant : le groupe du corps (tourné d'un quart de tour,
 * abaissé de 2,8 m), qui porte fuselage, ailes, hélices, inscriptions, soute et lampes.
 * @returns {{modele: THREE.Group, lampe: THREE.MeshBasicMaterial, soute: THREE.MeshStandardMaterial,
 *   materiauHelice: THREE.MeshStandardMaterial, disque: THREE.MeshBasicMaterial, feu: (vert: boolean) => void}}
 */
export function creerA400M() {
  const tampon = base64GzVersTampon(GEOMETRIE_A400M.b64);

  // Géométries décodées : positions Int16 quantifiées, normales Int8, uv Uint16 ou couleurs Uint8.
  const geometries = {};
  const inverseQ = 1 / GEOMETRIE_A400M.Q;
  for (const m of GEOMETRIE_A400M.meta) {
    const geom = new THREE.BufferGeometry();
    const p16 = new Int16Array(tampon, m.p, m.nv * 3);
    const positions = new Float32Array(m.nv * 3);
    for (let i = 0; i < positions.length; i++) positions[i] = p16[i] * inverseQ;
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(tampon, m.nn, m.nv * 3), 3, true));
    if (m.c !== undefined) {
      const c8 = new Uint8Array(tampon, m.c, m.nv * 3);
      const couleurs = new Float32Array(m.nv * 3);
      const c = new THREE.Color();
      for (let i = 0; i < m.nv; i++)
        c.setRGB(c8[i * 3] / 255, c8[i * 3 + 1] / 255, c8[i * 3 + 2] / 255, THREE.SRGBColorSpace).toArray(couleurs, i * 3);
      geom.setAttribute("color", new THREE.BufferAttribute(couleurs, 3));
    } else geom.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(tampon, m.u, m.nv * 2), 2, true));
    geom.setIndex(new THREE.BufferAttribute(new Uint16Array(tampon, m.i, m.ni), 1));
    geometries[m.n] = geom;
  }

  // Matériaux par maillage (photo si disponible), créés à la demande.
  const chargeur = new THREE.TextureLoader();
  const materiaux = {};
  const materiau = (nom) =>
    (materiaux[nom] ??= (() => {
      const options = { color: 0xffffff, roughness: 0.62, metalness: 0.12 };
      if (TEXTURES_A400M[nom]) {
        options.map = chargeur.load(TEXTURES_A400M[nom]);
        options.map.colorSpace = THREE.SRGBColorSpace;
        options.map.wrapS = options.map.wrapT = THREE.RepeatWrapping;
        options.map.anisotropy = 8;
        options.color = new THREE.Color(1.75, 1.78, 1.75);
      } else options.color = 0xa3adb2;
      const mat = new THREE.MeshStandardMaterial(options);
      if (nom.startsWith("fus")) {
        // Fuselage : double face, porte latérale découpée.
        mat.side = THREE.DoubleSide;
        mat.onBeforeCompile = (s) =>
          injecter(
            s,
            "vO=position;",
            "{vec2 q=abs(vec2(vO.z+.18,vO.y-2.8))-vec2(.40,.83);float dd=length(max(q,0.))-.12;if(abs(vO.x)>1.5&&dd<0.)discard;}",
          );
      }
      return mat;
    })());

  const matCouleurs = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
  const matHelice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, transparent: true, opacity: 0.42 });

  // Disque des hélices en rotation.
  const matDisque = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    opacity: 0.5,
    map: textureCanvas(256, 256, (ctx, l) => {
      const degrade = ctx.createRadialGradient(l / 2, l / 2, 10, l / 2, l / 2, l / 2);
      degrade.addColorStop(0, "rgba(20,22,24,.55)");
      degrade.addColorStop(0.9, "rgba(30,32,34,.28)");
      degrade.addColorStop(0.91, "rgba(214,184,60,.5)");
      degrade.addColorStop(0.985, "rgba(214,184,60,.4)");
      degrade.addColorStop(1, "rgba(214,184,60,0)");
      ctx.fillStyle = degrade;
      ctx.beginPath();
      ctx.arc(l / 2, l / 2, l / 2, 0, 7);
      ctx.fill();
    }),
  });

  // Cocarde et inscription.
  const texCocarde = textureCanvas(256, 256, (ctx) => {
    for (const [r, couleur] of [
      [126, "#f1c232"],
      [120, "#c9252c"],
      [82, "#f4f4f2"],
      [44, "#20408c"],
    ]) {
      ctx.fillStyle = couleur;
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, 7);
      ctx.fill();
    }
  });
  const texTexte = textureCanvas(1536, 116, (ctx, l, h) => {
    ctx.fillStyle = "#20262b";
    ctx.font = '600 88px "Segoe UI",Arial,sans-serif';
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText("ARMÉE DE L'AIR ET DE L'ESPACE", l / 2, h / 2 + 4, l - 10);
  });
  const plaque = (map) =>
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const matCocarde = plaque(texCocarde);
  const matTexte = plaque(texTexte);

  // Lampe de soute (rouge, verte au feu vert) et parois de soute.
  const matLampe = new THREE.MeshBasicMaterial({ color: 0xff2a22 });
  const matSoute = new THREE.MeshStandardMaterial({
    color: 0x7f8a84,
    side: THREE.BackSide,
    roughness: 0.9,
    emissive: 0x6a2018,
    emissiveIntensity: 0.5,
  });
  matSoute.onBeforeCompile = (s) =>
    injecter(
      s,
      "vO=position+vec3(0.,3.65,4.);",
      "{vec2 q=abs(vec2(vO.z+.18,vO.y-2.8))-vec2(.40,.83);if(abs(vO.x)>2.2&&length(max(q,0.))-.12<0.)discard;float l=step(.93,fract(vO.z*1.4))+step(.95,fract(vO.y*1.1));diffuseColor.rgb*=1.-.28*min(l,1.);}",
    );

  const modele = new THREE.Group();
  const corps = new THREE.Group();
  corps.rotation.y = Math.PI / 2;
  corps.position.y = -2.8;
  modele.add(corps);

  // Maillages principaux (hors hélices).
  for (const nom in geometries)
    if (!nom.startsWith("prop")) {
      const maillage = new THREE.Mesh(geometries[nom], nom == "divers" ? matCouleurs : materiau(nom));
      maillage.castShadow = maillage.receiveShadow = true;
      corps.add(maillage);
    }

  // Hélices : moyeu « I » (intérieur) et « O » (extérieur), de chaque côté.
  const pivots = { I: [6.83, 4.725, 10.87], O: [12.735, 4.395, 9.17] };
  for (const cle of ["I", "O"])
    for (const cote of [0, 1]) {
      const helice = new THREE.Group();
      const p = pivots[cle];
      const x = cote ? p[0] : -p[0];
      helice.position.set(x, p[1], p[2]);
      helice.name = "prop";
      for (const partie of "BS") {
        const m = new THREE.Mesh(geometries["prop" + cle + cote + partie], partie == "B" ? matHelice : matCouleurs);
        m.position.set(-x, -p[1], -p[2]);
        m.castShadow = partie == "S";
        helice.add(m);
      }
      const disque = new THREE.Mesh(new THREE.CircleGeometry(2.72, 40), matDisque);
      disque.renderOrder = 2;
      helice.add(disque);
      corps.add(helice);
    }

  // Inscriptions plaquées (grilles de points).
  for (const nom in GEOMETRIE_A400M.decals) {
    const d = GEOMETRIE_A400M.decals[nom];
    const geom = new THREE.BufferGeometry();
    const uv = [];
    const indices = [];
    for (let y = 0; y < d.ny; y++)
      for (let z = 0; z < d.nz; z++) {
        uv.push(z / (d.nz - 1), y / (d.ny - 1));
        if (z && y) {
          const o = y * d.nz + z;
          indices.push(o - d.nz - 1, o - d.nz, o, o - d.nz - 1, o, o - 1);
        }
      }
    geom.setAttribute("position", new THREE.Float32BufferAttribute(d.p, 3));
    geom.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    corps.add(new THREE.Mesh(geom, nom[0] == "t" ? matTexte : matCocarde));
  }

  const mat = (couleur) => new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.8 });
  for (const s of [-1, 1]) {
    // Cocardes d'aile.
    const cocarde = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32), matCocarde);
    cocarde.rotation.set(-Math.PI / 2, 0, 0);
    cocarde.position.set(s * 18.2, 5.47, 2.45);
    corps.add(cocarde);
    // Battants de porte ouverts.
    const battant = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.55), materiau("fus_x"));
    battant.position.set(s * 3, 2.75, 0.62);
    battant.rotation.y = s * 0.75;
    corps.add(battant);
    // Marchepied.
    const marche = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 1), mat(0x3d4549));
    marche.position.set(s * 2.85, 1.83, -0.18);
    corps.add(marche);
  }

  // Volume intérieur de la soute.
  const soute = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.7, 17), matSoute);
  soute.position.set(0, 3.65, 4);
  corps.add(soute);
  for (const s of [-1, 1]) {
    // Câbles d'ouverture automatique.
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 16, 6).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xb9c0c2, metalness: 0.6, roughness: 0.4 }),
    );
    cable.position.set(s * 1.25, 4.35, 4);
    corps.add(cable);
    // Banquettes.
    const banquette = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.06, 13),
      new THREE.MeshStandardMaterial({ color: 0x8e3b34, roughness: 0.9 }),
    );
    banquette.position.set(s * 2, 2.3, 7.4);
    corps.add(banquette);
  }

  // Lampes de saut près des portes.
  const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), matLampe);
  lampe.name = "lampe";
  for (const s of [-1, 1]) {
    const copie = lampe.clone();
    copie.position.set(s * 2.2, 3.95, -0.18);
    corps.add(copie);
  }

  return {
    modele,
    lampe: matLampe,
    soute: matSoute,
    materiauHelice: matHelice,
    disque: matDisque,
    /** Allume le feu vert (true) ou rouge (false). */
    feu(vert) {
      matLampe.color.set(vert ? 0x35ff6a : 0xff2a22);
      matSoute.emissive.set(vert ? 0x1f6a35 : 0x6a2018);
    },
  };
}
