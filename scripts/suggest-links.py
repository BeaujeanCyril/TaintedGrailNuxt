"""Propose les cartes voisines de chaque carte Lieu en comparant les bords des illustrations.

    python scripts/suggest-links.py <dossier du contenu>

Le dossier est celui produit par extract-app-content.py (images/<jeu>/<numero>.jpg). Écrit
suggestions.json à côté, par jeu :
  sides     pour chaque carte et côté, les trois meilleures candidates avec leur écart
            (0 = bords identiques ; sous 10 quasi sûr, vers 20 douteux)
  variants  les groupes de cartes qui partagent un emplacement (une carte et celle qui la
            remplace) : leurs propres bords sont presque identiques
Ce ne sont que des propositions : elles se valident dans l'administration. Demande Pillow.
"""
import glob
import json
import os
import re
import sys

from PIL import Image, ImageChops, ImageStat

W, H = 900, 1319
# Recouvrement des illustrations voisines, en pixels sur 900 de large (voir cardBleed dans utils/games.ts)
OVERLAP = {'tg-dernier-chevalier': 47}
DEFAULT_OVERLAP = 34
OPPOSITE = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}
# Deux cartes partagent un emplacement si trois de leurs quatre bords diffèrent de moins que ceci
VARIANT_MAX = 11


def strip(image, side, o):
    box = {'E': (W - o, 0, W, H), 'W': (0, 0, o, H), 'S': (0, H - o, W, H), 'N': (0, 0, W, o)}[side]
    part = image.crop(box)
    return part.resize((17, 330)) if side in 'EW' else part.resize((225, 17))


def diff(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


def suggest(folder, o):
    strips = {}
    for path in glob.glob(os.path.join(folder, '*.jpg')):
        m = re.fullmatch(r'(\d+)\.jpg', os.path.basename(path))
        if not m or m.group(1) == '999':
            continue
        image = Image.open(path).convert('RGB')
        if image.size != (W, H):
            image = image.resize((W, H))
        for side in 'NESW':
            strips[(int(m.group(1)), side)] = strip(image, side, o)
    numbers = sorted({n for n, _ in strips})

    # Cartes d'un même emplacement : regroupées de proche en proche
    group = {n: n for n in numbers}
    for i, a in enumerate(numbers):
        for b in numbers[i + 1:]:
            third = sorted(diff(strips[(a, side)], strips[(b, side)]) for side in 'NESW')[2]
            if third <= VARIANT_MAX:
                old, new = group[b], group[a]
                for n in numbers:
                    if group[n] == old:
                        group[n] = new
    variants = {}
    for n in numbers:
        variants.setdefault(group[n], []).append(n)
    variants = [g for g in variants.values() if len(g) > 1]

    # Une carte du même emplacement n'est jamais une voisine
    sides = {}
    for n in numbers:
        sides[n] = {}
        for side in 'NESW':
            ranked = sorted((diff(strips[(n, side)], strips[(m, OPPOSITE[side])]), m)
                            for m in numbers if group[m] != group[n])
            sides[n][side] = [{'number': m, 'score': round(score, 1)} for score, m in ranked[:3]]
    return {'sides': sides, 'variants': variants}


def main():
    root = sys.argv[1]
    result = {}
    for folder in sorted(glob.glob(os.path.join(root, 'images', '*'))):
        game = os.path.basename(folder)
        result[game] = suggest(folder, OVERLAP.get(game, DEFAULT_OVERLAP))
        print(game, len(result[game]['sides']), 'cartes,', result[game]['variants'])
    with open(os.path.join(root, 'suggestions.json'), 'w', encoding='utf-8') as f:
        json.dump(result, f)


if __name__ == '__main__':
    main()
