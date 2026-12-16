// Rognage des illustrations de lieu. Deux cartes voisines portent chacune, sur leur bord commun,
// une bande où le dessin de l'autre est répété : pour qu'elles se raccordent, chacune en retire
// la moitié. La largeur de cette bande change d'une paire à l'autre : quand elle a été mesurée
// (scripts/suggest-links.py, « overlaps »), on prend la mesure ; sinon la marge réglée pour le jeu.
import type { Direction } from '~/utils/directions'

// overlaps[a][côté][b] : largeur de la bande commune entre a et sa voisine b, en part de la
// largeur (côtés E et W) ou de la hauteur (N et S) de l'image
export type Overlaps = Record<number, Partial<Record<Direction, Record<number, number>>>>
// Part de l'image retirée sur chaque bord
export type Crop = Record<Direction, number>

const IMAGE_W = 1015
const IMAGE_H = 1488

export function defaultCrop(bleed: number): Crop {
  const vertical = bleed * IMAGE_W / IMAGE_H // la marge est la même en pixels sur les quatre bords
  return { W: bleed, E: bleed, N: vertical, S: vertical }
}

// Rognage d'une carte d'après ses voisines affichées (aucune voisine de ce côté : la marge du jeu)
export function cropFor(number: number, neighbors: Partial<Record<Direction, number>>, overlaps: Overlaps | undefined, bleed: number): Crop {
  const crop = defaultCrop(bleed)
  for (const d of Object.keys(neighbors) as Direction[]) {
    const measured = overlaps?.[number]?.[d]?.[neighbors[d]!]
    if (measured !== undefined) crop[d] = measured / 2
  }
  return crop
}

// Place l'image dans sa case : la partie gardée remplit exactement la case.
// zoom (1 par défaut) : grossit l'image autour du centre de la case, le débordement est rogné par la case
export function cropStyle(crop: Crop, zoom = 1) {
  const w = 1 - crop.W - crop.E
  const h = 1 - crop.N - crop.S
  const left = (-crop.W / w) * 100
  const top = (-crop.N / h) * 100
  return {
    left: `${50 - (50 - left) * zoom}%`,
    top: `${50 - (50 - top) * zoom}%`,
    width: `${(1 / w) * 100 * zoom}%`,
    height: `${(1 / h) * 100 * zoom}%`
  }
}

// Superpose des recouvrements réglés à la main (aperçu ou enregistrés) aux recouvrements mesurés
export function mergeOverlaps(base: Overlaps | undefined, extra: Overlaps | undefined): Overlaps {
  const out: Overlaps = {}
  for (const src of [base, extra]) {
    if (!src) continue
    for (const [n, sides] of Object.entries(src)) {
      const number = Number(n)
      const target = (out[number] ??= {})
      for (const [side, neighbors] of Object.entries(sides ?? {})) {
        const d = side as Direction
        target[d] = { ...(target[d] ?? {}), ...(neighbors ?? {}) }
      }
    }
  }
  return out
}
