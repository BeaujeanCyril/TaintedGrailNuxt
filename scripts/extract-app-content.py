"""Extrait le contenu de référence (lieux en français) de l'appli officielle.

    python scripts/extract-app-content.py <AppContent> <dossier de sortie>

<AppContent> est le dossier récupéré sur le téléphone : il contient appData.sqlite
et campaigns/<campagne>/<lieu>/vertical.jpg.

Sortie (à garder HORS du dépôt git : ce contenu appartient à l'éditeur) :
    locations.json                    lieux de chaque jeu
    images/<jeu>/<numéro>.jpg         illustration, largeur 900 px
    images/<jeu>/<numéro>.thumb.jpg   vignette, largeur 240 px

Nécessite Pillow. La base est ouverte en lecture seule.
"""
import json
import os
import sqlite3
import sys

from PIL import Image

LANG_FR = 7
# Campagne de l'appli -> identifiant du jeu dans utils/games.ts (éditions 1.0)
CAMPAIGNS = {
    1: 'tg-chute-avalon',
    22: 'tg-age-legendes',
    23: 'tg-dernier-chevalier',
    24: 'tg-mort-rouge',
    26: 'kings-of-ruin',
}
SIZES = (('.jpg', 900, 82), ('.thumb.jpg', 240, 78))


def clean(text):
    text = (text or '').strip()
    return text or None


def main(app_content, out_dir):
    db = sqlite3.connect('file:' + os.path.join(app_content, 'appData.sqlite').replace('\\', '/')
                         + '?mode=ro&immutable=1', uri=True)
    locations = []
    for camp_id, game in CAMPAIGNS.items():
        rows = db.execute(
            'select l._id, l.displayNumber, t.name, t.dream, t.nightmare, t.menhirCost '
            'from Location l join LocationTexts t on t._idLoc = l._id and t._idLang = ? '
            'where l._campId = ? order by l.displayNumber', (LANG_FR, camp_id)).fetchall()
        os.makedirs(os.path.join(out_dir, 'images', game), exist_ok=True)
        for loc_id, number, name, dream, nightmare, menhir in rows:
            image = None
            source = os.path.join(app_content, 'campaigns', str(camp_id), str(loc_id), 'vertical.jpg')
            if os.path.isfile(source):
                image = f'{game}/{number}'
                with Image.open(source) as img:
                    img = img.convert('RGB')
                    for suffix, width, quality in SIZES:
                        target = os.path.join(out_dir, 'images', game, f'{number}{suffix}')
                        if os.path.isfile(target):
                            continue
                        copy = img.copy()
                        copy.thumbnail((width, width * 3))
                        copy.save(target, 'JPEG', quality=quality, optimize=True)
            locations.append({
                'game': game,
                'number': number,
                'name': clean(name) or f'Lieu {number}',
                'dream': clean(dream),
                'nightmare': clean(nightmare),
                'menhirCost': clean(menhir),
                'image': image,
            })
        print(f'{game} : {len(rows)} lieux')

    with open(os.path.join(out_dir, 'locations.json'), 'w', encoding='utf-8') as f:
        json.dump(locations, f, ensure_ascii=False, indent=1)
    print(f'{len(locations)} lieux -> {out_dir}')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
