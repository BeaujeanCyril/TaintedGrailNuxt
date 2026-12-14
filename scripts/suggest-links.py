"""Propose les cartes voisines de chaque carte Lieu en comparant les bords des illustrations.

    python scripts/suggest-links.py <dossier du contenu>

Le dossier est celui produit par extract-app-content.py (images/<jeu>/<numero>.jpg). Écrit
suggestions.json à côté, par jeu :
  sides     pour chaque carte et côté, les trois meilleures candidates avec leur écart
            (0 = bords identiques ; sous 10 quasi sûr, vers 20 douteux)
            Pour un jeu « bord à bord » (CONTINUOUS), l'écart mesure la netteté du choix :
            16 / (deuxième écart / meilleur écart). Sous 12, la meilleure candidate devance
            la suivante d'un tiers ; 16 = ex æquo.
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
# Jeux dont les illustrations se prolongent bord à bord, sans bande en double : on y compare le
# dernier liseré d'une carte au premier de l'autre (continuité), et non deux bandes identiques.
CONTINUOUS = {'tg-mort-rouge'}
EDGE = 16         # largeur du liseré comparé, en pixels
EDGE_STEPS = 60   # nombre de points du profil de couleur le long du bord
OPPOSITE = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}
# Deux cartes partagent un emplacement si trois de leurs quatre bords diffèrent de moins que ceci
VARIANT_MAX = 11


def strip(image, side, o):
    box = {'E': (W - o, 0, W, H), 'W': (0, 0, o, H), 'S': (0, H - o, W, H), 'N': (0, 0, W, o)}[side]
    part = image.crop(box)
    return part.resize((17, 330)) if side in 'EW' else part.resize((225, 17))


def edge(image, side):
    box = {'E': (W - EDGE, 0, W, H), 'W': (0, 0, EDGE, H), 'S': (0, H - EDGE, W, H), 'N': (0, 0, W, EDGE)}[side]
    part = image.crop(box)
    if side in 'EW':
        return part.resize((1, EDGE_STEPS), Image.BOX)
    return part.resize((round(EDGE_STEPS * W / H), 1), Image.BOX)


def diff(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


def suggest(folder, o, continuous=False):
    strips = {}
    edges = {}
    for path in glob.glob(os.path.join(folder, '*.jpg')):
        m = re.fullmatch(r'(\d+)\.jpg', os.path.basename(path))
        if not m or m.group(1) == '999':
            continue
        image = Image.open(path).convert('RGB')
        if image.size != (W, H):
            image = image.resize((W, H))
        for side in 'NESW':
            strips[(int(m.group(1)), side)] = strip(image, side, o)
            edges[(int(m.group(1)), side)] = edge(image, side)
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
    source = edges if continuous else strips
    ranked = {(n, side): sorted((diff(source[(n, side)], source[(m, OPPOSITE[side])]), m)
                                for m in numbers if group[m] != group[n])
              for n in numbers for side in 'NESW'}
    sides = {}
    for n in numbers:
        sides[n] = {}
        for side in 'NESW':
            mine = ranked[(n, side)]
            if not continuous:
                sides[n][side] = [{'number': m, 'score': round(score, 1)} for score, m in mine[:3]]
                continue
            # Bord à bord : l'écart brut dit peu (beaucoup de bords se ressemblent), c'est l'avance
            # de la première candidate sur la suivante qui compte, vue des deux cartes.
            best, m = mine[0]
            second = next(score for score, x in mine if group[x] != group[m])
            margin = second / max(best, 0.01)
            back = ranked[(m, OPPOSITE[side])]
            if group[back[0][1]] == group[n]:
                theirs = next(score for score, x in back if group[x] != group[n])
                margin = min(margin, theirs / max(back[0][0], 0.01))
            out = [{'number': m, 'score': round(16 / margin, 1)}]
            out += [{'number': x, 'score': round(16 * score / second, 1)} for score, x in mine[1:3]]
            sides[n][side] = out
    return {'sides': sides, 'variants': variants}


def main():
    root = sys.argv[1]
    result = {}
    for folder in sorted(glob.glob(os.path.join(root, 'images', '*'))):
        game = os.path.basename(folder)
        result[game] = suggest(folder, OVERLAP.get(game, DEFAULT_OVERLAP), game in CONTINUOUS)
        print(game, len(result[game]['sides']), 'cartes,', result[game]['variants'])
    with open(os.path.join(root, 'suggestions.json'), 'w', encoding='utf-8') as f:
        json.dump(result, f)


if __name__ == '__main__':
    main()
