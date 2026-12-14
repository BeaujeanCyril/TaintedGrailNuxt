// Reconstruit la carte complète d'un jeu à partir des côtés de ses cartes Lieu : ceux qui sont
// confirmés (clés de direction saisies) et, là où rien n'est saisi, ceux que propose l'analyse
// des illustrations. Sert à l'administration ; aucune campagne n'entre en jeu ici.
import { DIRECTIONS, NO_NEIGHBOR, type Direction } from '~/utils/directions'

export interface Candidate { number: number; score: number }
export type Suggestions = Record<number, Partial<Record<Direction, Candidate[]>>>
export type Links = Record<number, Partial<Record<Direction, number>>>

// Regroupe les cartes d'un même emplacement (une carte et celles qui la remplacent) sous une seule,
// la représentante : côtés confirmés et propositions sont ramenés à elle. spots : numéro -> emplacement.
export function mergeSpots(numbers: number[], spots: Record<number, number | null | undefined>, links: Links, suggestions: Suggestions) {
  const groups = new Map<number, number[]>()
  for (const n of numbers) {
    const key = spots[n] ?? n
    groups.set(key, [...(groups.get(key) ?? []), n])
  }
  const repOf: Record<number, number> = {}
  const variants: Record<number, number[]> = {}
  for (const group of groups.values()) {
    const rep = Math.min(...group)
    variants[rep] = group.sort((a, b) => a - b)
    for (const n of group) repOf[n] = rep
  }
  const rep = (n: number) => repOf[n] ?? n
  const mergedLinks: Links = {}
  const mergedSuggestions: Suggestions = {}
  for (const [r, group] of Object.entries(variants)) {
    const id = Number(r)
    for (const d of DIRECTIONS) {
      // côté confirmé : le premier trouvé parmi les cartes de l'emplacement
      for (const n of group) {
        const v = links[n]?.[d.key]
        if (v === undefined) continue
        if (v !== NO_NEIGHBOR && rep(v) === id) continue
        ;(mergedLinks[id] ??= {})[d.key] = v === NO_NEIGHBOR ? NO_NEIGHBOR : rep(v)
        break
      }
      // propositions : les meilleures de tout le groupe, une seule par emplacement voisin
      const best = new Map<number, number>()
      for (const n of group) {
        for (const c of suggestions[n]?.[d.key] ?? []) {
          const target = rep(c.number)
          if (target !== id && (best.get(target) ?? Infinity) > c.score) best.set(target, c.score)
        }
      }
      if (best.size) {
        (mergedSuggestions[id] ??= {})[d.key] = [...best.entries()]
          .map(([number, score]) => ({ number, score }))
          .sort((a, b) => a.score - b.score)
      }
    }
  }
  return { reps: Object.keys(variants).map(Number), variants, links: mergedLinks, suggestions: mergedSuggestions }
}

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

// Pose les cartes en deux temps. D'abord les côtés confirmés : les cartes qu'ils relient forment
// des blocs rigides. Ensuite les propositions, qui ne servent qu'à accrocher un bloc entier à un
// autre, si toutes ses cartes tombent sur des cases libres. Une carte placée à la main n'est donc
// jamais déplacée par une proposition. Chaque ensemble de cartes reliées forme une « île ».
export function buildMap(numbers: number[], links: Links, suggestions: Suggestions, maxScore: number) {
  const known = new Set(numbers)
  const sorted = [...numbers].sort((a, b) => a - b)

  // 1) blocs des côtés confirmés, en coordonnées locales
  const blockOf = new Map<number, number>()
  const blocks: { number: number; x: number; y: number }[][] = []
  for (const start of sorted) {
    if (blockOf.has(start)) continue
    const tiles = [{ number: start, x: 0, y: 0 }]
    const cells = new Set(['0,0'])
    blockOf.set(start, blocks.length)
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i]
      for (const d of DIRECTIONS) {
        const m = links[t.number]?.[d.key]
        const x = t.x + d.dx
        const y = t.y + d.dy
        if (!m || !known.has(m) || blockOf.has(m) || cells.has(`${x},${y}`)) continue
        blockOf.set(m, blocks.length)
        cells.add(`${x},${y}`)
        tiles.push({ number: m, x, y })
      }
    }
    blocks.push(tiles)
  }

  // 2) îles : les blocs accrochés entre eux par les propositions
  const used = new Set<number>()
  const islands: Island[] = []
  const alone: number[] = []
  for (let b = 0; b < blocks.length; b++) {
    if (used.has(b)) continue
    used.add(b)
    const tiles: MapTile[] = blocks[b].map(t => ({ ...t, proposed: false }))
    const cells = new Set(tiles.map(t => `${t.x},${t.y}`))
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i]
      for (const d of DIRECTIONS) {
        const side = sideOf(t.number, d.key, links, suggestions, maxScore)
        if (side.status !== 'proposed') continue
        const other = blockOf.get(side.number)
        if (other === undefined || used.has(other)) continue
        const anchor = blocks[other].find(x => x.number === side.number)!
        const dx = t.x + d.dx - anchor.x
        const dy = t.y + d.dy - anchor.y
        if (blocks[other].some(x => cells.has(`${x.x + dx},${x.y + dy}`))) continue
        used.add(other)
        for (const x of blocks[other]) {
          cells.add(`${x.x + dx},${x.y + dy}`)
          tiles.push({ number: x.number, x: x.x + dx, y: x.y + dy, proposed: x.number === side.number })
        }
      }
    }
    if (tiles.length === 1) { alone.push(tiles[0].number); continue }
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
