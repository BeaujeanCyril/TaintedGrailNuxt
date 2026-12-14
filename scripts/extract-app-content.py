"""Extrait le contenu de référence (lieux et journal d'exploration, en français) de l'appli officielle.

    python scripts/extract-app-content.py <AppContent> <dossier de sortie>

<AppContent> est le dossier récupéré sur le téléphone : il contient appData.sqlite
et campaigns/<campagne>/<lieu>/vertical.jpg.

Sortie (à garder HORS du dépôt git : ce contenu appartient à l'éditeur) :
    locations.json                    lieux de chaque jeu
    verses.json                       versets du journal d'exploration
    images/<jeu>/<numéro>.jpg         illustration du lieu, largeur 900 px
    images/<jeu>/<numéro>.thumb.jpg   vignette, largeur 240 px
    images/<jeu>/v<verset>.jpg        carte illustrant un verset

Nécessite Pillow. La base est ouverte en lecture seule.
"""
import json
import os
import sqlite3
import sys

from PIL import Image

LANG_FR = 7
LANG_EN = 1
# Campagne de l'appli -> identifiant du jeu dans utils/games.ts (éditions 1.0)
CAMPAIGNS = {
    1: 'tg-chute-avalon',
    22: 'tg-age-legendes',
    23: 'tg-dernier-chevalier',
    24: 'tg-mort-rouge',
    26: 'kings-of-ruin',
}
SIZES = (('.jpg', 900, 82), ('.thumb.jpg', 240, 78))
# Ordre de lecture d'un verset : le texte, les conditions, puis les choix
ELEMENT_ORDER = {0: 0, -1: 1, 1: 2, 2: 3}
CARD_BACKGROUND = (41, 37, 36)  # stone-800, derrière les coins transparents des cartes


def clean(text):
    text = (text or '').strip()
    return text or None


def save_jpeg(img, target, width, quality):
    if os.path.isfile(target):
        return
    copy = img.copy()
    copy.thumbnail((width, width * 3))
    copy.save(target, 'JPEG', quality=quality, optimize=True)


def extract_locations(db, app_content, out_dir):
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
                        save_jpeg(img, os.path.join(out_dir, 'images', game, f'{number}{suffix}'), width, quality)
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
    return locations


def verse_image(app_content, out_dir, camp_id, game, loc_id, verse_id):
    """Carte d'un verset : la version française, sinon l'anglaise. Renvoie (chemin, langue)."""
    for lang, code in ((LANG_FR, 'fr'), (LANG_EN, 'en')):
        source = os.path.join(app_content, 'campaigns', str(camp_id), str(loc_id), f'v{verse_id}_{lang}.png')
        if os.path.isfile(source):
            target = os.path.join(out_dir, 'images', game, f'v{verse_id}.jpg')
            if not os.path.isfile(target):
                with Image.open(source) as img:
                    img = img.convert('RGBA')
                    flat = Image.new('RGB', img.size, CARD_BACKGROUND)
                    flat.paste(img, mask=img.split()[3])
                    save_jpeg(flat, target, 700, 85)
            return f'{game}/v{verse_id}', code
    return None, None


def extract_verses(db, app_content, out_dir):
    location_numbers = dict(db.execute('select _id, displayNumber from Location'))
    # La base n'a pas d'index sur ces tables : on les charge une fois plutôt que d'interroger par verset
    texts = dict(db.execute('select _idElem, text from ElemetText where _idLang = ?', (LANG_FR,)))
    elements_of = {}
    for elem_id, verse_id, kind in db.execute('select _id, _idVer, type from VerseElements order by _id'):
        elements_of.setdefault(verse_id, []).append((elem_id, kind))
    choice_texts = {c: (req, res) for c, req, res in
                    db.execute('select _idChoice, reqTxt, resTxt from ChoiceInfoText where _idLang = ?', (LANG_FR,))}
    choices_of = {}
    for choice_id, elem_id, target_loc, target_verse in db.execute(
            'select _id, _elemId, _idTargetLoc, _idTargetVer from ChoiceInfo order by _id'):
        choices_of.setdefault(elem_id, []).append((target_loc, target_verse) + choice_texts.get(choice_id, (None, None)))
    verses = []
    for camp_id, game in CAMPAIGNS.items():
        rows = db.execute(
            'select v._id, v.displayNumber, l._id, l.displayNumber from Verse v '
            'join Location l on l._id = v._locationId where l._campId = ? order by v._id', (camp_id,)).fetchall()
        for verse_id, number, loc_id, loc_number in rows:
            elements = []
            for elem_id, kind in elements_of.get(verse_id, []):
                outcomes = []
                for target_loc, target_verse, req, res in choices_of.get(elem_id, []):
                    outcomes.append({
                        'req': clean(req),
                        'res': clean(res),
                        'verse': target_verse,
                        # lieu d'arrivée, donné seulement quand le choix ne vise pas un verset précis
                        'location': location_numbers.get(target_loc) if target_verse is None else None,
                    })
                elements.append({'type': kind, 'text': clean(texts.get(elem_id)), 'outcomes': outcomes})
            elements.sort(key=lambda e: ELEMENT_ORDER.get(e['type'], 9))  # tri stable : l'ordre de l'appli est gardé
            image, image_lang = verse_image(app_content, out_dir, camp_id, game, loc_id, verse_id)
            verses.append({
                'id': verse_id,
                'game': game,
                'locationNumber': loc_number,
                'number': number,
                'elements': elements,
                'image': image,
                'imageLang': image_lang,
            })
        print(f'{game} : {len(rows)} versets')
    return verses


def main(app_content, out_dir):
    db = sqlite3.connect('file:' + os.path.join(app_content, 'appData.sqlite').replace('\\', '/')
                         + '?mode=ro&immutable=1', uri=True)
    os.makedirs(out_dir, exist_ok=True)
    for name, data in (('locations', extract_locations(db, app_content, out_dir)),
                       ('verses', extract_verses(db, app_content, out_dir))):
        with open(os.path.join(out_dir, f'{name}.json'), 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        print(f'{len(data)} {name} -> {out_dir}')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
