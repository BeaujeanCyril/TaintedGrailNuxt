// Reconstruit la carte complète d'un jeu à partir des côtés de ses cartes Lieu. Sert à
// l'administration ; aucune campagne n'entre en jeu ici. Trois sources, par ordre de poids :
//   links        les clés de direction saisies (un numéro, ou 0 : pas de passage de ce côté)
//   attach       les cartes accrochées : voisines par le dessin, sans clé entre elles
//   suggestions  ce que propose l'analyse des illustrations, là où rien n'est encore fixé
import { DIRECTIONS, NO_NEIGHBOR, type Direction } from '~/utils/directions'

export interface Candidate { number: number; score: number }
export type Suggestions = Record<number, Partial<Record<Direction, Candidate[]>>>
export type Links = Record<number, Partial<Record<Direction, number>>>
export interface MapData { links: Links; attach: Links; suggestions: Suggestions }

export type Side =
  | { status: 'confirmed'; number: number }                  // clé de direction saisie
  | { status: 'attached'; number: number }                   // accrochée, sans passage
  | { status: 'proposed'; number: number; score: number; noKey: boolean } // noKey : un des deux côtés est noté sans passage
  | { status: 'none' }                                       // pas de passage, et rien d'accroché
  | { status: 'unknown' }

export interface MapTile { number: number; x: number; y: number; proposed: boolean }
export interface Island { tiles: MapTile[]; minX: number; minY: number; cols: number; rows: number }

function opposite(d: Direction) {
  return DIRECTIONS.find(x => x.key === d)!.opposite
}

// Ramène une table de côtés aux représentantes des emplacements : un numéro l'emporte sur « 0 »
function mergeSides(variants: Record<number, number[]>, rep: (n: number) => number, sides: Links) {
  const out: Links = {}
  for (const [r, group] of Object.entries(variants)) {
    const id = Number(r)
    for (const d of DIRECTIONS) {
      const values = group.map(n => sides[n]?.[d.key]).filter((v): v is number => v !== undefined)
      const neighbor = values.find(v => v !== NO_NEIGHBOR && rep(v) !== id)
      if (neighbor !== undefined) (out[id] ??= {})[d.key] = rep(neighbor)
      else if (values.includes(NO_NEIGHBOR)) (out[id] ??= {})[d.key] = NO_NEIGHBOR
    }
  }
  return out
}

// Regroupe les cartes d'un même emplacement (une carte et celles qui la remplacent) sous une seule,
// la représentante : côtés, accroches et propositions sont ramenés à elle. spots : numéro -> emplacement.
export function mergeSpots(numbers: number[], spots: Record<number, number | null | undefined>, raw: MapData) {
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
  const suggestions: Suggestions = {}
  for (const [r, group] of Object.entries(variants)) {
    const id = Number(r)
    for (const d of DIRECTIONS) {
      // les meilleures propositions de tout le groupe, une seule par emplacement voisin
      const best = new Map<number, number>()
      for (const n of group) {
        for (const c of raw.suggestions[n]?.[d.key] ?? []) {
          const target = rep(c.number)
          if (target !== id && (best.get(target) ?? Infinity) > c.score) best.set(target, c.score)
        }
      }
      if (best.size) {
        (suggestions[id] ??= {})[d.key] = [...best.entries()]
          .map(([number, score]) => ({ number, score }))
          .sort((a, b) => a.score - b.score)
      }
    }
  }
  const data: MapData = {
    links: mergeSides(variants, rep, raw.links),
    attach: mergeSides(variants, rep, raw.attach),
    suggestions
  }
  return { reps: Object.keys(variants).map(Number), variants, data }
}

// Retire les propositions qui relieraient un lieu « à part » à la carte principale : ces lieux
// forment leur propre groupe, même quand leur dessin ressemble à celui d'une carte du plateau.
export function withoutCrossing(suggestions: Suggestions, apart: Set<number>): Suggestions {
  if (!apart.size) return suggestions
  const out: Suggestions = {}
  for (const [n, sides] of Object.entries(suggestions)) {
    const mine = apart.has(Number(n))
    out[Number(n)] = Object.fromEntries(Object.entries(sides).map(([d, list]) =>
      [d, (list ?? []).filter(c => apart.has(c.number) === mine)]))
  }
  return out
}

// Une proposition n'est retenue que si elle est réciproque (chaque carte désigne l'autre en
// premier), assez nette (écart sous le seuil) et si le côté d'en face n'a pas déjà une voisine.
// Un côté noté « pas de passage » peut quand même recevoir une proposition : elle sera une accroche.
export function sideOf(number: number, d: Direction, data: MapData, maxScore: number): Side {
  const known = data.links[number]?.[d]
  if (known) return { status: 'confirmed', number: known }
  const attached = data.attach[number]?.[d]
  if (attached) return { status: 'attached', number: attached }
  const fallback: Side = known === NO_NEIGHBOR ? { status: 'none' } : { status: 'unknown' }
  const best = data.suggestions[number]?.[d]?.[0]
  if (!best || best.score > maxScore) return fallback
  const back = opposite(d)
  const theirs = data.links[best.number]?.[back]
  if (theirs || data.attach[best.number]?.[back]) return fallback
  if (data.suggestions[best.number]?.[back]?.[0]?.number !== number) return fallback
  return { status: 'proposed', number: best.number, score: best.score, noKey: known === NO_NEIGHBOR || theirs === NO_NEIGHBOR }
}

// Pose les cartes en deux temps. D'abord ce qui est fixé (clés et accroches) : les cartes ainsi
// reliées forment des blocs rigides. Ensuite les propositions, qui ne servent qu'à accrocher un
// bloc entier à un autre, si toutes ses cartes tombent sur des cases libres. Une carte placée à
// la main n'est donc jamais déplacée par une proposition. Chaque ensemble relié forme une « île ».
export function buildMap(numbers: number[], data: MapData, maxScore: number) {
  const known = new Set(numbers)
  const sorted = [...numbers].sort((a, b) => a - b)

  // 1) blocs fixés, en coordonnées locales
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
        const m = data.links[t.number]?.[d.key] || data.attach[t.number]?.[d.key]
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
        const side = sideOf(t.number, d.key, data, maxScore)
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
