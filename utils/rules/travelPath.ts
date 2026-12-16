// Voyage en plusieurs pas (Tainted Grail) : 1 énergie par pas, chaque pas vers un lieu voisin relié par
// une clé de direction (livret p. 8, jamais en diagonale). Logique pure, partagée serveur / tests.
// Le Wyrd : quand au moins un menhir est actif, on ne voyage pas vers ni dans un lieu hors de portée
// (utils/rules/wyrd.ts) ; le « déplacement spécial » de l'appli reste la sortie pour les effets de jeu.
import { DIRECTIONS, effectiveSides, type Direction, type LinkMap } from '~/utils/directions'

export interface PathTile { number: number; x: number; y: number }
interface Replacement { fromNumber: number; toNumber: number }

// Ordre fixe des directions pour que le chemin choisi soit toujours le même : N, E, S, W
const ORDER: Direction[] = ['N', 'E', 'S', 'W']
export const MAX_TRAVEL_STEPS = 4

export type TravelPathResult =
  | { ok: true; path: number[] }
  | { ok: false; reason: 'unreachable' | 'too-long' | 'wyrd'; message: string; at?: number }

function neighbours(tile: PathTile, tiles: PathTile[], links: LinkMap, replacements: Replacement[]): PathTile[] {
  const result: PathTile[] = []
  const mySides = effectiveSides(tile.number, links, replacements)
  for (const key of ORDER) {
    const d = DIRECTIONS.find(x => x.key === key)!
    const other = tiles.find(t => t.x === tile.x + d.dx && t.y === tile.y + d.dy)
    if (!other) continue
    const linked = mySides[key] === other.number
      || effectiveSides(other.number, links, replacements)[d.opposite] === tile.number
    if (linked) result.push(other)
  }
  return result
}

// Plus court chemin de `from` à `to` sur les cartes posées. `lit` : lieux éclairés par un menhir actif,
// ou null quand la règle du Wyrd ne s'applique pas. Avec `lit`, on cherche d'abord un chemin qui y reste.
export function findTravelPath(opts: {
  from: number
  to: number
  tiles: PathTile[]
  links: LinkMap
  replacements: Replacement[]
  lit: Set<number> | null
  maxSteps?: number
}): TravelPathResult {
  const { from, to, tiles, links, replacements, lit } = opts
  const max = opts.maxSteps ?? MAX_TRAVEL_STEPS
  const start = tiles.find(t => t.number === from)
  if (!start || !tiles.some(t => t.number === to)) {
    return { ok: false, reason: 'unreachable', message: `Le lieu ${start ? to : from} n'est pas sur le plateau` }
  }

  const bfs = (allowed: (n: number) => boolean): number[] | null => {
    const previous = new Map<number, number>()
    const seen = new Set<number>([from])
    let frontier: PathTile[] = [start]
    while (frontier.length) {
      const next: PathTile[] = []
      for (const t of frontier) {
        for (const n of neighbours(t, tiles, links, replacements)) {
          if (seen.has(n.number) || !allowed(n.number)) continue
          seen.add(n.number)
          previous.set(n.number, t.number)
          if (n.number === to) {
            const path = [to]
            while (path[0] !== from) path.unshift(previous.get(path[0])!)
            return path
          }
          next.push(n)
        }
      }
      frontier = next
    }
    return null
  }

  const inRange = lit && lit.size ? bfs(n => n === from || lit.has(n)) : null
  const any = bfs(() => true)
  const best = lit && lit.size ? inRange : any
  if (!best) {
    if (any && lit && lit.size) {
      const outside = any.slice(1).find(n => !lit.has(n))!
      return {
        ok: false, reason: 'wyrd', at: outside,
        message: `Le lieu ${outside} est hors de portée d'un menhir actif (Wyrd) : on ne peut ni y voyager ni le traverser. Un effet de jeu peut permettre un déplacement spécial`
      }
    }
    return { ok: false, reason: 'unreachable', message: `Aucun chemin de clés de direction ne relie ${from} et ${to} sur les cartes posées` }
  }
  if (best.length - 1 > max) {
    return { ok: false, reason: 'too-long', message: `Le trajet ${best.join(' → ')} fait ${best.length - 1} pas : au-delà de ${max}, faites-le pas à pas ou par un déplacement spécial` }
  }
  return { ok: true, path: best }
}
