import sys, numpy as np, trimesh
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
m = trimesh.load(sys.argv[1]); out = sys.argv[2]
V, F, FN = m.vertices - m.bounds.mean(0), m.faces, m.face_normals
Ld = np.array([-.4, -.55, .75]); Ld /= np.linalg.norm(Ld)
def zbuf(el, az, W=760, Hh=520, s=3.2):
    e, a = np.radians(el), np.radians(az)
    fwd = -np.array([np.cos(e)*np.cos(a), np.cos(e)*np.sin(a), np.sin(e)])      # direction de visée
    right = np.cross(fwd, [0, 0, 1]); right /= np.linalg.norm(right); up = np.cross(right, fwd)
    P = np.stack([V @ right, V @ up, V @ -fwd], 1); P[:, 0] = P[:, 0]*s + W/2; P[:, 1] = Hh/2 - P[:, 1]*s
    img = np.full((Hh, W, 3), 0.93); Z = np.full((Hh, W), -1e9)
    shade = 0.40 + 0.60*np.clip(np.abs(FN @ Ld), 0, 1)
    for f, sh in zip(F, shade):
        t = P[f]; x0, y0 = np.floor(t[:, :2].min(0)).astype(int); x1, y1 = np.ceil(t[:, :2].max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W-1), min(y1, Hh-1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1+1)+.5, np.arange(y0, y1+1)+.5)
        d = (t[1,1]-t[2,1])*(t[0,0]-t[2,0]) + (t[2,0]-t[1,0])*(t[0,1]-t[2,1])
        if abs(d) < 1e-9: continue
        l0 = ((t[1,1]-t[2,1])*(xs-t[2,0]) + (t[2,0]-t[1,0])*(ys-t[2,1]))/d
        l1 = ((t[2,1]-t[0,1])*(xs-t[2,0]) + (t[0,0]-t[2,0])*(ys-t[2,1]))/d
        l2 = 1-l0-l1; ins = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        z = l0*t[0,2] + l1*t[1,2] + l2*t[2,2]
        sub = Z[y0:y1+1, x0:x1+1]; ok = ins & (z > sub)
        sub[ok] = z[ok]; img[y0:y1+1, x0:x1+1][ok] = np.array((.36, .45, .31))*sh*1.5
    return np.clip(img, 0, 1)
views = [(24, -48, "3/4 avant — rampe relevée"), (30, 218, "3/4 arrière — pilotage, tourelleaux"), (88, -90, "Dessus — cale, membrures, plancher"), (6, -90, "Profil")]
fig, axs = plt.subplots(2, 2, figsize=(15, 10.5), dpi=120, facecolor="#e9ecef")
for ax, (el, az, t) in zip(axs.ravel(), views): ax.imshow(zbuf(el, az)); ax.set_title(t); ax.axis("off")
fig.suptitle("Higgins boat 1/50 — rendu du STL réel (221 × 68 × 45 mm)", fontsize=13); fig.tight_layout(); fig.savefig(out, bbox_inches="tight")
