import { resolveLocation } from './games'

// Les 4 côtés d'une carte Lieu. x croît vers la droite, y vers le bas.
export type Direction = 'N' | 'W' | 'E' | 'S'

export const DIRECTIONS: { key: Direction; dx: number; dy: number; label: string; opposite: Direction }[] = [
  { key: 'N', dx: 0, dy: -1, label: 'Haut', opposite: 'S' },
  { key: 'W', dx: -1, dy: 0, label: 'Gauche', opposite: 'E' },
  { key: 'E', dx: 1, dy: 0, label: 'Droite', opposite: 'W' },
  { key: 'S', dx: 0, dy: 1, label: 'Bas', opposite: 'N' }
]

// Dans GameLocationLink.neighbor : "on sait qu'il n'y a pas de carte de ce côté"
export const NO_NEIGHBOR = 0

export type SideMap = Partial<Record<Direction, number>>
export type LinkMap = Record<number, SideMap>
interface Replacement { fromNumber: number; toNumber: number }

// Numéros qui désignent la même place sur le plateau : la carte, et celles qu'elle a remplacées
export function sameSpotNumbers(number: number, replacements: Replacement[]): number[] {
  const replaced = replacements
    .filter(r => r.fromNumber !== number && resolveLocation(r.fromNumber, replacements) === number)
    .map(r => r.fromNumber)
  return [...replaced, number]
}

// Côtés d'une carte dans une campagne donnée, en tenant compte des lieux retirés :
// - un voisin retiré est remplacé par la carte qui a pris sa place ;
// - une carte qui en remplace une autre est posée au même endroit : tant que ses propres
//   côtés ne sont pas notés, elle garde ceux de la carte remplacée.
export function effectiveSides(number: number, links: LinkMap, replacements: Replacement[]): SideMap {
  const sides: SideMap = {}
  for (const n of sameSpotNumbers(number, replacements)) Object.assign(sides, links[n] ?? {})
  for (const key of Object.keys(sides) as Direction[]) {
    const neighbor = sides[key]!
    if (neighbor === NO_NEIGHBOR) continue
    const resolved = resolveLocation(neighbor, replacements)
    if (resolved === number) delete sides[key]
    else sides[key] = resolved
  }
  return sides
}
