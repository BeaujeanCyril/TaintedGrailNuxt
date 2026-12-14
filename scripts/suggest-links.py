"""Propose les cartes voisines de chaque carte Lieu en comparant les bords des illustrations.

    python scripts/suggest-links.py <dossier du contenu>

Le dossier est celui produit par extract-app-content.py (images/<jeu>/<numero>.jpg). Écrit
suggestions.json à côté : pour chaque jeu, carte et côté, les trois meilleures candidates avec
leur écart (0 = bords identiques ; sous 10 quasi sûr, vers 20 douteux). Ce ne sont que des
propositions : elles se valident dans l'administration. Demande Pillow.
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
    out = {}
    for n in numbers:
        out[n] = {}
        for side in 'NESW':
            ranked = sorted((diff(strips[(n, side)], strips[(m, OPPOSITE[side])]), m) for m in numbers if m != n)
            out[n][side] = [{'number': m, 'score': round(score, 1)} for score, m in ranked[:3]]
    return out


def main():
    root = sys.argv[1]
    result = {}
    for folder in sorted(glob.glob(os.path.join(root, 'images', '*'))):
        game = os.path.basename(folder)
        result[game] = suggest(folder, OVERLAP.get(game, DEFAULT_OVERLAP))
        print(game, len(result[game]), 'cartes')
    with open(os.path.join(root, 'suggestions.json'), 'w', encoding='utf-8') as f:
        json.dump(result, f)


if __name__ == '__main__':
    main()
