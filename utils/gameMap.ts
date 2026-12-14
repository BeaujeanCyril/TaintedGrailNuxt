// Reconstruit la carte complète d'un jeu à partir des côtés de ses cartes Lieu : ceux qui sont
// confirmés (clés de direction saisies) et, là où rien n'est saisi, ceux que propose l'analyse
// des illustrations. Sert à l'administration ; aucune campagne n'entre en jeu ici.
import { DIRECTIONS, NO_NEIGHBOR, type Direction } from '~/utils/directions'

export interface Candidate { number: number; score: number }
export type Suggestions = Record<number, Partial<Record<Direction, Candidate[]>>>
export type Links = Record<number, Partial<Record<Direction, number>>>

export type Side =
  | { status: 'confirmed'; number: number }
  | { status: 'none' }                              // confirmé : aucune carte de ce côté
  | { status: 'proposed'; number: number; score: number }
  | { status: 'unknown' }

export interface MapTile { number: number; x: number; y: number; proposed: boolean }
export interface Island { tiles: MapTile[]; minX: number; minY: number; cols: number; rows: number }

function opposite(d: Direction) {
  return DIRECTIONS.find(x => x.key === d)!.opposite
}

// Une proposition n'est retenue que si elle est réciproque (chaque carte désigne l'autre en
// premier), assez nette (écart sous le seuil) et si le côté d'en face n'est pas déjà saisi.
export function sideOf(number: number, d: Direction, links: Links, suggestions: Suggestions, maxScore: number): Side {
  const known = links[number]?.[d]
  if (known === NO_NEIGHBOR) return { status: 'none' }
  if (known) return { status: 'confirmed', number: known }
  const best = suggestions[number]?.[d]?.[0]
  if (!best || best.score > maxScore) return { status: 'unknown' }
  const back = opposite(d)
  if (links[best.number]?.[back] !== undefined) return { status: 'unknown' }
  if (suggestions[best.number]?.[back]?.[0]?.number !== number) return { status: 'unknown' }
  return { status: 'proposed', number: best.number, score: best.score }
}

// Pose les cartes de proche en proche. Chaque groupe de cartes reliées forme une « île ».
// Une carte déjà posée, ou une case déjà prise (cartes qui partagent un emplacement), est laissée.
export function buildMap(numbers: number[], links: Links, suggestions: Suggestions, maxScore: number) {
  const placed = new Set<number>()
  const islands: Island[] = []
  const alone: number[] = []
  for (const start of [...numbers].sort((a, b) => a - b)) {
    if (placed.has(start)) continue
    const tiles: MapTile[] = [{ number: start, x: 0, y: 0, proposed: false }]
    const cells = new Set(['0,0'])
    placed.add(start)
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i]
      for (const d of DIRECTIONS) {
        const side = sideOf(t.number, d.key, links, suggestions, maxScore)
        if (side.status !== 'confirmed' && side.status !== 'proposed') continue
        const x = t.x + d.dx
        const y = t.y + d.dy
        if (placed.has(side.number) || cells.has(`${x},${y}`) || !numbers.includes(side.number)) continue
        placed.add(side.number)
        cells.add(`${x},${y}`)
        tiles.push({ number: side.number, x, y, proposed: side.status === 'proposed' })
      }
    }
    if (tiles.length === 1) { alone.push(start); continue }
    const minX = Math.min(...tiles.map(t => t.x))
    const minY = Math.min(...tiles.map(t => t.y))
    islands.push({
      tiles, minX, minY,
      cols: Math.max(...tiles.map(t => t.x)) - minX + 1,
      rows: Math.max(...tiles.map(t => t.y)) - minY + 1
    })
  }
  islands.sort((a, b) => b.tiles.length - a.tiles.length)
  return { islands, alone }
}
