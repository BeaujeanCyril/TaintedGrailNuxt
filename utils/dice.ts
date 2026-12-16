// Jets de dé demandés par le journal. Un verset dit « Lancez un dé en ajoutant votre @Caution@ » puis offre des issues
// par tranche (« 1-4 », « 5-6 », « 7+ »). Ce module repère le jet, la caractéristique à ajouter et les tranches, et dit
// quelle tranche correspond à un résultat. L'écran s'en sert pour proposer un lancer et mettre en avant l'issue qui
// correspond : le texte du verset reste affiché tel quel, aucune issue n'est masquée ni bloquée.
// Module sans dépendance Vue : le serveur l'utilise aussi, pour lire la valeur ajoutée dans la fiche du personnage.

import { TRAITS, type TraitKey } from '~/utils/games'

export interface DiceElement {
  type: number
  text: string | null
  outcomes: { req: string | null }[]
}
// d6 : le dé à six faces. token : « lancez un cadran », qui se joue avec le jeton Graal / Crâne.
export type DiceKind = 'd6' | 'token'
export type DiceFace = 'grail' | 'skull'

export interface DiceBand {
  element: number // index dans les éléments du verset
  outcome: number | null // l'issue précise, ou null : tout l'élément (un choix dont l'intitulé est la tranche)
  label: string // « 5+ », « 1-4 », « Crâne »
  min: number | null
  max: number | null
  face: DiceFace | null
  rest: boolean // issue sans tranche écrite : elle reçoit ce que les autres ne couvrent pas
}
export interface DiceRoll {
  index: number // numéro du jet dans le verset
  kind: DiceKind
  source: number // élément qui demande le jet : le lancer s'affiche sous sa phrase
  traits: TraitKey[] // caractéristiques ajoutées au dé (leur somme) ; « soit… soit… » : au choix
  either: boolean
  mult: number // « ajoutez 2 pour chacun de vos points de… »
  half: boolean // « la moitié de votre… » (arrondie à l'inférieur)
  extra: boolean // le texte ajoute encore autre chose, que l'appli ne calcule pas
  bands: DiceBand[]
}
// Ce qu'un jet a donné : le dé (ou la face), ce qui s'y ajoute, le total
export interface DiceResult {
  kind: DiceKind
  die: number | null
  face: DiceFace | null
  bonus: number
  bonusLabel: string
  total: number | null
  roller: string | null
}

const TOKEN_TRAIT: Record<string, TraitKey> = {
  aggression: 'aggression', agression: 'aggression', agrression: 'aggression', courage: 'courage',
  practicality: 'pragmatism', pragmatism: 'pragmatism', empathy: 'empathy', empathie: 'empathy',
  caution: 'caution', prudence: 'caution', spirituality: 'spirituality'
}
const TRAIT_LABEL = new Map(TRAITS.map(t => [t.key, t.label]))
export const traitLabel = (key: string) => TRAIT_LABEL.get(key as TraitKey) ?? key

const plain = (s: string | null | undefined) => (s ?? '').normalize('NFC').replace(/<\/?[a-z]+>/gi, '').replace(/\s+/g, ' ').trim()

const D6 = /(?<![\p{L}])lanc(?:e|ez|er)\s+(?:un|le|1)\s+d[ée](?![\p{L}])/iu
const DIAL = /(?<![\p{L}])lanc(?:e|ez|er)\s+(?:un|le)\s+cadran(?![\p{L}])|(?<![\p{L}])toss\s+a\s+dial(?![\p{L}])/iu
// Plusieurs dés : pas pris en charge (le verset reste lisible, sans aide)
const MANY = /(?<![\p{L}])lanc(?:e|ez|er)\s+(?:\d+|deux|trois|quatre)\s+d[ée]s(?![\p{L}])/iu
const EXTRA = /(?<![\p{L}])plus\s+\d|ainsi\s+que|(?<![\p{L}])si(?![\p{L}])|(?<![\p{L}])(?:Rep|Rich|Nour|Mag|Exp)(?![\p{L}])|pion|menhir|statut|total\s+obtenu|\+\s*\d|pour\s+chaque\s|par\s+trait|le\s+nombre\s+de|valeur\s+de|en\s+groupe|le\s+plus\s+[ée]lev/iu

// La phrase qui demande le jet, à partir de « lancez… »
function clause(text: string, from: number) {
  const tail = text.slice(from)
  const end = tail.search(/[.!?:;](?:\s|$)/)
  return end < 0 ? tail : tail.slice(0, end)
}

// « 1-4 », « 5+ », « 7 ou plus », « 2 ou moins », « 6 » en tête d'un texte : la tranche et ce qui la suit
const RANGE = /^\s*(?:(\d+)\s*[-–—]\s*(\d+)|(\d+)\s*\+|(\d+)\s*ou\s+plus|(\d+)\s*ou\s+moins|(\d+)(?=\s*(?:[-–—:.)]|$)))(?![\d@\p{L}])/u
export function parseRange(text: string | null | undefined): { label: string; min: number | null; max: number | null } | null {
  const t = plain(text)
  const m = RANGE.exec(t)
  if (!m) return null
  // « 1 ou 2 » ou « 2, 4 » : une liste de valeurs, pas une tranche
  if (/^\s*(?:ou|et|,)\s*\d/i.test(t.slice(m[0].length))) return null
  if (m[1] !== undefined) return { label: `${m[1]}-${m[2]}`, min: +m[1], max: +m[2] }
  if (m[3] !== undefined) return { label: `${m[3]}+`, min: +m[3], max: null }
  if (m[4] !== undefined) return { label: `${m[4]}+`, min: +m[4], max: null }
  if (m[5] !== undefined) return { label: `${m[5]} ou moins`, min: null, max: +m[5] }
  return { label: m[6], min: +m[6], max: +m[6] }
}
const FACE = /^\s*(?:si\s+le\s+r[ée]sultat\s+est\s+)?(?:le\s+|la\s+)?(Graal|Cr[âa]ne|Grail|Skull)(?![\p{L}])/iu
function parseFace(text: string | null | undefined): { label: string; face: DiceFace } | null {
  const m = FACE.exec(plain(text))
  if (!m) return null
  const skull = /^(?:cr|sk)/i.test(m[1])
  return { label: skull ? 'Crâne' : 'Graal', face: skull ? 'skull' : 'grail' }
}

function bandsFor(elements: DiceElement[], source: number, stop: number, kind: DiceKind): DiceBand[] {
  const bands: DiceBand[] = []
  const parse = (text: string | null | undefined) => {
    if (kind === 'token') { const f = parseFace(text); return f ? { label: f.label, min: null, max: null, face: f.face } : null }
    const r = parseRange(text)
    return r ? { ...r, face: null } : null
  }
  for (let e = source; e < stop; e++) {
    const el = elements[e]
    if (el.type === 2) {
      if (e === source) continue
      const found = parse(el.text)
      if (found) { bands.push({ element: e, outcome: null, rest: false, ...found }); continue }
      if (bands.length) break // un vrai choix après les tranches : elles s'arrêtent là
      continue
    }
    if (el.type === 0) continue
    // Condition : ses issues portent la tranche dans leur prérequis, la dernière sans prérequis reçoit le reste
    const found = el.outcomes.map(o => parse(o.req))
    if (!found.some(Boolean)) continue
    el.outcomes.forEach((o, j) => {
      const f = found[j]
      if (f) bands.push({ element: e, outcome: j, rest: false, ...f })
      else if (!plain(o.req)) bands.push({ element: e, outcome: j, rest: true, label: 'autres résultats', min: null, max: null, face: null })
    })
  }
  return bands
}

// Les jets demandés dans un verset, dans l'ordre de lecture
export function findDiceRolls(elements: DiceElement[]): DiceRoll[] {
  const sources: { index: number; kind: DiceKind; from: number }[] = []
  elements.forEach((el, index) => {
    if (el.type === 2) return // l'intitulé d'un choix n'est pas une consigne
    const text = plain(el.text)
    if (!text || MANY.test(text)) return
    const d = DIAL.exec(text)
    const six = D6.exec(text)
    const m = six && (!d || six.index <= d.index) ? six : d
    if (m) sources.push({ index, kind: m === six ? 'd6' : 'token', from: m.index })
  })
  return sources.map((s, n) => {
    const text = plain(elements[s.index].text)
    const said = clause(text, s.from)
    const tokens = [...said.matchAll(/@(\w+)@/g)].map(x => x[1].toLowerCase())
    const traits = [...new Set(tokens.map(t => TOKEN_TRAIT[t]).filter(Boolean))] as TraitKey[]
    const either = /soit\s+(?:votre\s+)?@\w+@[^@]*soit\s+(?:votre\s+)?@\w+@/iu.test(said) && traits.length > 1
    const per = /(\d+)\s+pour\s+chac\w+\s+de\s+vos\s+points/iu.exec(said)
    const half = /la\s+moiti[ée]\s+de\s+(?:votre|vos)/iu.test(said)
    // Une caractéristique inconnue (Terreur, Armée…) ou une consigne qu'on ne sait pas lire : l'utilisateur ajoute lui-même
    const unknownToken = tokens.some(t => !TOKEN_TRAIT[t])
    const extra = s.kind === 'd6' && (unknownToken || EXTRA.test(said.replace(/pour\s+chac\w+\s+de\s+vos\s+points/iu, '')))
    const next = sources[n + 1]?.index ?? elements.length
    return {
      index: n, kind: s.kind, source: s.index,
      traits: s.kind === 'd6' ? traits : [], either: s.kind === 'd6' && either,
      mult: per ? +per[1] : 1, half, extra,
      bands: bandsFor(elements, s.index, next, s.kind)
    }
  })
}

// Valeur ajoutée au dé par un personnage : la somme des caractéristiques demandées (une seule si « soit… soit… »),
// doublée, triplée… « pour chacun de vos points », ou réduite de moitié (arrondie à l'inférieur)
export function diceBonus(roll: Pick<DiceRoll, 'traits' | 'either' | 'mult' | 'half'>, stats: Partial<Record<string, number>>, chosen?: string | null): { value: number; parts: { trait: string; value: number }[] } {
  const keys = roll.either ? [roll.traits.includes(chosen as TraitKey) ? chosen! : roll.traits[0]].filter(Boolean) : roll.traits
  const parts = keys.map(trait => ({ trait, value: Number.isFinite(stats[trait]) ? stats[trait]! : 0 }))
  const sum = parts.reduce((a, p) => a + p.value, 0)
  return { value: roll.half ? Math.floor(sum / 2) : sum * (roll.mult || 1), parts }
}
export function diceBonusLabel(roll: Pick<DiceRoll, 'traits' | 'either' | 'mult' | 'half'>, chosen?: string | null): string {
  const keys = roll.either ? [roll.traits.includes(chosen as TraitKey) ? chosen! : roll.traits[0]].filter(Boolean) : roll.traits
  const names = keys.map(traitLabel).join(' + ')
  return roll.half ? `la moitié de ${names}` : roll.mult > 1 ? `${roll.mult} × ${names}` : names
}

// La tranche qui correspond à un résultat, ou null (aucune tranche écrite ne le couvre, et pas d'issue « autres »)
export function bandOf(roll: Pick<DiceRoll, 'kind' | 'bands'>, result: Pick<DiceResult, 'total' | 'face'>): DiceBand | null {
  const written = roll.bands.filter(b => !b.rest)
  const hit = roll.kind === 'token'
    ? written.find(b => b.face === result.face)
    : result.total === null ? undefined : written.find(b => (b.min === null || result.total! >= b.min) && (b.max === null || result.total! <= b.max))
  return hit ?? roll.bands.find(b => b.rest) ?? null
}
