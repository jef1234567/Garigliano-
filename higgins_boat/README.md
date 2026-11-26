# Higgins boat (LCVP) 1/50 — jouet de bain, PLA, Prusa MK4S

Fichier à imprimer : `higgins_boat_1-50.stl` (221 × 68 × 45 mm, coque + rampe imprimée en place, **une seule impression**).
Le script `higgins.py` régénère le STL (`pip install manifold3d trimesh numpy`) ; `verify.py` refait les contrôles ; `render.py` fait les rendus.

## Réglages PrusaSlicer conseillés (non testés sur machine : je n'ai pas de slicer ici)
- Profil MK4S, buse 0,4, PLA, couche 0,2 mm (QUALITY). Poser le fond à plat, sans rotation, sans supports, sans jupe/bord.
- Périmètres : 4 (minimum), couches pleines haut/bas : 5. Remplissage 10 % gyroïde.
- Laisser actifs « Détecter les périmètres de pont » et le ventilateur à fond sur les ponts. Pas de lissage (ironing).
- Étanchéité : débit (extrusion multiplier) calibré ; si le caisson se remplit d'eau, réduire la vitesse des périmètres externes.
- Après impression : plier la rampe doucement plusieurs fois pour libérer la charnière (jeu radial 0,3 mm). Si elle reste collée, mettre 0,35–0,4 dans `higgins.py` (`1.5 + 0.3`).

## Contrôles faits sur le fichier (calcul, pas essai réel)
- Maillage fermé, fond à z = 0 ; 2 corps (coque, rampe) + 12 cavités scellées (caisson de flottabilité sous le plancher, 56 cm³, et pieds creux des tourelleaux).
- Jeu coque/rampe 0,3 mm ; rampe libre de 0° à 90° sans collision, butée juste après la verticale.
- Flottaison : 81 g réaliste → tirant d'eau ≈ 6 mm ; même plein (134 g, pire cas) ≈ 10 mm sur 30 mm de bord.

## Précautions
- Jouet à surveiller (canons de 3,6 mm × 10 mm, bittes) ; pas certifié « jouet » : à éviter pour les moins de 3 ans.
- PLA : pas d'eau chaude (> ~50 °C), rincer et sécher après le bain (la charnière retient de l'eau).
