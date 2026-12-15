// Valeurs des plateaux et des personnages réglées dans l'administration (/admin/characters).
// utils/games.ts garde les valeurs d'origine ; ce qui est saisi dans l'administration est rangé en
// base (ReferenceDoc « roster ») et vient les remplacer ici, en mémoire, côté serveur comme côté page.
// Ces valeurs servent à créer un personnage et au Cours du Jour : un personnage déjà en campagne
// garde ses compteurs.
import { GAMES, RESOURCE_KEYS, TG_SUPPORTS, TRAITS, type CharacterDef, type ResourceKey, type SupportDef, type TraitKey } from '~/utils/games'

export const SUPPORT_FIELDS = [
  { key: 'energy', label: 'Énergie de base' },
  { key: 'energyBonus', label: 'Cases bonus' },
  { key: 'exhaustedBelow', label: 'Épuisé sous' },
  { key: 'health', label: 'Santé de base' },
  { key: 'terror', label: 'Terreur de base' },
  { key: 'madFrom', label: 'Folie à partir de' },
  { key: 'terrorMax', label: 'Fin de la piste de Terreur' }
] as const
export type SupportField = typeof SUPPORT_FIELDS[number]['key']

export interface CharacterOverride {
  support?: string | null // plateau du personnage ; null = aucun (énergie et santé saisies à la main)
  energy?: number | null
  health?: number | null
  traits?: Partial<Record<TraitKey, number>>
  start?: Partial<Record<ResourceKey, number>>
}
export interface Roster {
  supports: Record<string, Partial<Record<SupportField, number>>>
  characters: Record<string, CharacterOverride>
}

// Chaque fiche de personnage une seule fois (les quatre boîtes de Tainted Grail partagent les leurs)
export function allCharacters(): CharacterDef[] {
  return [...new Set(GAMES.flatMap(g => g.characters))]
}

// Valeurs d'origine, gardées pour pouvoir y revenir
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const DEFAULT_SUPPORTS: SupportDef[] = copy(TG_SUPPORTS)
const DEFAULT_CHARACTERS = new Map(allCharacters().map(c => [c.name, copy(c)]))

const MAX_VALUE = 20
const isValue = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_VALUE

// Vérifie une saisie et n'en garde que ce qui est connu. Lève une erreur lisible sinon.
export function cleanRoster(input: any): Roster {
  const roster: Roster = { supports: {}, characters: {} }
  for (const s of TG_SUPPORTS) {
    const given = input?.supports?.[s.id]
    if (!given) continue
    const out: Partial<Record<SupportField, number>> = {}
    for (const f of SUPPORT_FIELDS) {
      if (given[f.key] === undefined) continue
      if (!isValue(given[f.key])) throw new Error(`${s.label} : « ${f.label} » doit être un entier de 0 à ${MAX_VALUE}`)
      out[f.key] = given[f.key]
    }
    roster.supports[s.id] = out
  }
  for (const c of allCharacters()) {
    const given = input?.characters?.[c.name]
    if (!given) continue
    const out: CharacterOverride = {}
    if (given.support !== undefined) {
      if (given.support !== null && !TG_SUPPORTS.some(s => s.id === given.support)) throw new Error(`${c.name} : plateau inconnu`)
      out.support = given.support
    }
    for (const key of ['energy', 'health'] as const) {
      if (given[key] === undefined) continue
      if (given[key] !== null && !isValue(given[key])) throw new Error(`${c.name} : valeur invalide`)
      out[key] = given[key]
    }
    if (given.traits) {
      out.traits = {}
      for (const t of TRAITS) {
        if (given.traits[t.key] === undefined) continue
        if (!isValue(given.traits[t.key])) throw new Error(`${c.name} : « ${t.label} » doit être un entier de 0 à ${MAX_VALUE}`)
        out.traits[t.key] = given.traits[t.key]
      }
    }
    if (given.start) {
      out.start = {}
      for (const key of RESOURCE_KEYS) {
        if (given.start[key] === undefined) continue
        if (!isValue(given.start[key])) throw new Error(`${c.name} : ressource de départ invalide`)
        out.start[key] = given.start[key]
      }
    }
    roster.characters[c.name] = out
  }
  return roster
}

// Remet les valeurs d'origine puis pose celles de l'administration. Les fiches sont modifiées
// sur place : tout ce qui lit getGame().characters ou TG_SUPPORTS voit le résultat.
export function applyRoster(input: Partial<Roster> | null | undefined) {
  TG_SUPPORTS.forEach((s, i) => Object.assign(s, DEFAULT_SUPPORTS[i], input?.supports?.[s.id] ?? {}))
  for (const c of allCharacters()) {
    const base = copy(DEFAULT_CHARACTERS.get(c.name)!)
    const o = input?.characters?.[c.name] ?? {}
    const supportId = o.support !== undefined ? (o.support ?? undefined) : base.support
    const support = TG_SUPPORTS.find(s => s.id === supportId)
    c.support = support?.id
    c.traits = base.traits || o.traits ? { ...base.traits, ...o.traits } : undefined
    c.start = o.start ?? base.start
    // Sur un plateau, l'énergie, la santé et la couleur sont celles du plateau
    c.energy = support ? support.energy : (o.energy !== undefined ? o.energy : base.support ? null : base.energy)
    c.health = support ? support.health : (o.health !== undefined ? o.health : base.support ? null : base.health)
    c.color = support ? support.color : base.color
  }
}
