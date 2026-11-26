#!/usr/bin/env python3
"""Higgins boat (LCVP) ~1/50 - jouet de bain, FDM PLA, Prusa MK4S.
Génère higgins_boat_1-50.stl (coque + rampe imprimée en place, une seule impression).
Dépendances : pip install manifold3d trimesh numpy   (unités : mm)
Axes : x = proue(+)/poupe(0), y = travers, z = vertical ; fond à plat sur z=0."""
import sys, numpy as np, trimesh
from manifold3d import Manifold, CrossSection

L, H, T, FL = 220.0, 30.0, 2.4, 8.0       # longueur, hauteur bord, parois, plancher de cale
PH = 15.0                                  # hauteur poste de pilotage au-dessus du bord
WALL_CAV = 1.6                             # parois autour du caisson étanche
XH, ZH = L - 4.0, FL + 2.8                 # axe de charnière de rampe
GAP = 0.4                                  # jeu d'impression en place (mm)

def hw(x):                                  # demi-largeur en plan
    if x < 12: return 33 - (12 - x) * 0.9
    if x > 180: return 33 - (x - 180) / 40 * 9
    return 33.0
XS = np.linspace(0, L, 81)
def cs(pts): return CrossSection([np.array(pts, float)])
def rect(x0, x1, y0=-100, y1=100): return cs([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
def ext(c, z0, z1): return Manifold.extrude(c, z1 - z0).translate((0, 0, z0))
def box(x0, x1, y0, y1, z0, z1): return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))
def zcyl(cx, cy, z0, z1, r, n=32): return Manifold.cylinder(z1 - z0, r, r, n).translate((cx, cy, z0))
def ycyl(cx, cz, y0, y1, r, n=24): return Manifold.cylinder(y1 - y0, r, r, n).rotate((-90, 0, 0)).translate((cx, y0, cz))
def xcyl(x0, x1, cy, cz, r, n=8): return Manifold.cylinder(x1 - x0, r, r, n).rotate((0, 90, 0)).translate((x0, cy, cz))
def ext_y(c_xz, y0, y1):                    # extrude un profil (x,z) entre y0 et y1
    return Manifold.extrude(c_xz, y1 - y0).rotate((90, 0, 0)).translate((0, y1, 0))

plan = cs([(x, -hw(x)) for x in XS] + [(x, hw(x)) for x in XS[::-1]])
inner = plan.offset(-T, join_type=2)       # intérieur de la cale
hull = ext(plan, 0, H)
hull -= ext(cs([(x, -hw(x) + T) for x in XS[XS >= T]] + [(L + 2, -hw(L) + T), (L + 2, hw(L) - T)] +
               [(x, hw(x) - T) for x in XS[XS >= T][::-1]]), FL, H + 1)

# --- caisson de flottabilité étanche sous le plancher (cloisons pour limiter les ponts)
cav2d = plan.offset(-WALL_CAV, join_type=2) ^ rect(5, 205)
cav = ext(cav2d, WALL_CAV, FL - WALL_CAV)
cav -= box(0, L, -0.8, 0.8, 0, FL)
for xr in (50, 95, 140, 185): cav -= box(xr - 0.8, xr + 0.8, -50, 50, 0, FL)
hull -= cav

# --- ceinture de défense (rub rail) en deux marches, arrêtée avant la charnière
for off, z0, z1 in ((0.5, 10.4, 11.0), (1.0, 11.0, 12.4)):
    ring = ext(plan.offset(off, join_type=2) ^ rect(-5, 211), z0, z1) - ext(plan, z0 - 1, z1 + 1)
    hull += ring

# --- membrures et lattes de plancher
for x in np.arange(60, 173, 14):
    for s in (1, -1):
        y0, y1 = sorted((s * (hw(x) - T - 1.4), s * (hw(x) - T + 0.3)))
        hull += box(x, x + 2.4, y0, y1, FL - 0.2, H - 1)
for x in np.arange(52, 177, 9):
    hull += box(x, x + 3.5, -(hw(x) - T + 0.3), hw(x) - T + 0.3, FL - 0.2, FL + 1.0)

# --- poste de pilotage blindé (poupe)
XB = 48.0
shell = ext(plan ^ rect(0, XB), H - 0.5, H + PH) - ext(inner ^ rect(0, XB - 3), H - 1, H + PH + 1)
hull += shell
hull += box(XB - 3, XB, -(hw(XB) - T + 0.3), hw(XB) - T + 0.3, FL - 0.2, H + PH)
for yc in (-12, 0, 12):                      # fentes de visibilité
    hull -= box(XB - 3.2, XB + 0.2, yc - 4.5, yc + 4.5, H + PH - 7.5, H + PH - 4.5)
hull += zcyl(24, 0, FL - 0.2, H + 5, 2.0, 16) + zcyl(24, 0, H + 5, H + 6.2, 4.5, 24)   # barre/volant

# --- deux tourelleaux de mitrailleuse (creux étanche + bol + canons courts)
for s in (1, -1):
    cx, cy = 66.0, s * (hw(66) - T - 6.8)
    tub = zcyl(cx, cy, FL - 0.2, H + 8, 7.0)
    tub -= zcyl(cx, cy, FL + WALL_CAV, H - 1.0, 5.4)          # vide scellé
    tub -= zcyl(cx, cy, H + 1.5, H + 9, 5.2)                  # bol ouvert
    tub += zcyl(cx, cy, H + 1.4, H + 5.5, 2.2, 16) + box(cx - 1.5, cx + 3.5, cy - 3.9, cy + 3.9, H + 4.0, H + 7.0)
    for dy in (-2.1, 2.1): tub += xcyl(cx, cx + 10, cy + dy, H + 5.5, 1.8)
    hull += tub

# --- bittes d'amarrage + étoiles en relief sur les flancs
for s in (1, -1): hull += zcyl(L - 14, s * (hw(L - 14) - T / 2), H - 0.5, H + 4, 1.8, 16)
star = []
for k in range(10):
    r = 5.5 if k % 2 == 0 else 2.3; a = np.pi / 2 + k * np.pi / 5
    star.append((105 + r * np.cos(a), 19 + r * np.sin(a)))
for s in (1, -1):
    y0, y1 = sorted((s * (hw(105) - 0.4), s * (hw(105) + 0.7)))
    hull += ext_y(cs(star), y0, y1)

# --- rampe de proue : bossages + butée côté coque, panneau + tourillons côté rampe
WB = hw(XH) - T - 3.5                       # face intérieure des bossages
for s in (1, -1):
    y0, y1 = sorted((s * WB, s * (hw(XH) - T + 0.5)))
    hull += box(XH - 4, L, y0, y1, FL - 0.2, ZH + 4)
    yb0, yb1 = sorted((s * WB, s * (WB + 3.4)))
    hull -= ycyl(XH, ZH, yb0, yb1, 1.5 + 0.3)               # alésage, jeu radial 0,3
hull += box(XH - 4.6, XH - 3.3, -WB - 0.3, WB + 0.3, FL - 0.2, ZH + 12)  # butée arrière (hors du balayage de la rampe)

ramp = box(XH - 1.5, XH + 1.5, -(WB - GAP), WB - GAP, ZH - 1.5, H + 3)
for yc in (-12, -6, 0, 6, 12): ramp += box(XH + 1.4, XH + 2.3, yc - 0.7, yc + 0.7, ZH + 2, H + 2.2)  # nervures
for s in (1, -1):
    y0, y1 = sorted((s * (WB - GAP - 0.6), s * (WB - GAP + 3.0)))
    ramp += ycyl(XH, ZH, y0, y1, 1.5)

model = hull + ramp
assert model.status().name == "NoError", model.status()

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "higgins_boat_1-50.stl"
    m = model.to_mesh()
    tm = trimesh.Trimesh(m.vert_properties[:, :3], m.tri_verts, process=True)
    tm.export(out)
    print("écrit", out)
