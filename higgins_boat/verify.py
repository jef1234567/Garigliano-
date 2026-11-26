import trimesh, numpy as np
from higgins import *
tm = trimesh.load("higgins_boat_1-50.stl")
print("watertight:", tm.is_watertight, "| volume mm3:", round(tm.volume), "| bbox:", np.round(tm.bounds[1]-tm.bounds[0],1), "| min z:", round(tm.bounds[0][2],3))
parts = model.decompose(); print("corps séparés:", len(parts), [round(p.volume()) for p in parts])
print("jeu hull/rampe (mm) :", round(hull.min_gap(ramp, 5), 3))
# volume matière (limite haute = plein) et flottaison
V = hull.volume() + ramp.volume()
cav_v = cav.volume(); print("coque+rampe: %.1f cm3 ; caisson étanche : %.1f cm3" % (V/1e3, cav_v/1e3))
outer = ext(plan, 0, H)
for rho, lab in ((1.24, "plein (pire cas)"), (0.75, "réaliste (parois+infill 10%)")):
    m = V/1e3*rho
    lo, hi = 0, H
    for _ in range(30):
        d = (lo+hi)/2
        sub = (outer ^ box(-1, L+1, -100, 100, -1, d)).volume()/1e3
        lo, hi = (d, hi) if sub < m else (lo, d)
    print("masse %.0f g (%s) -> tirant d'eau %.1f mm sur %.0f mm de bord" % (m, lab, d, H))
