import type { TraitKey } from '~/utils/games'

export interface Entry {
  id?: number
  number: number
  info: string
  status: 'explored' | 'partial' | 'unknown' | null
}

export interface Location {
  id: number
  number: number
  name: string
  dream: string | null
  nightmare: string | null
  hasMenhir: boolean
  menhirNote: string | null
  entries: Entry[]
  notes: string | null
}

export interface Character {
  id: number
  characterType: string
  playerName: string
  food: number
  wealth: number
  experience: number
  magic: number
  prosperity: number
  reputation: number
  aggression: number
  courage: number
  pragmatism: number
  empathy: number
  caution: number
  spirituality: number
  energy: number
  health: number
  terror: number
  locationNumber: number | null
  traitCards: TraitCard[]
  tracks?: unknown // pistes du plateau du personnage (utils/rules/day.ts), quand il en a un
  passed?: boolean // a passé : plus d'action avant demain
}

export interface TraitCard {
  id: number
  trait: TraitKey
  number: number
}

export interface CampaignSecret {
  id: number
  number: number
  characterId: number | null
  createdAt?: string // date d'entrée de la carte dans la campagne
}

export interface SaveCharacter {
  id: number
  characterType: string
  playerName: string
  food: number
  wealth: number
  experience: number
  magic: number
  prosperity: number
  reputation: number
  aggression: number
  courage: number
  pragmatism: number
  empathy: number
  caution: number
  spirituality: number
  energy: number
  health: number
  terror: number
  locationNumber: number | null
}

export interface Save {
  id: number
  name: string
  chapter: string | null
  createdAt: string
  characters: SaveCharacter[]
}

export interface Replacement {
  id: number
  fromNumber: number
  toNumber: number
}

// Précurseur ou gardien posé sur le plateau
export interface Marker {
  id: number
  kind: 'precursor' | 'guardian'
  name: string | null
  locationNumber: number | null
}

export interface Menhir {
  id: number
  intensity: number | null // cadran ; null = menhir inactif
  locationNumber: number | null
}

export interface Campaign {
  id: number
  name: string
  game: string
  chapterSlices: string
  currentChapter: string | null
  chapterPart?: number | null
  chapterHistory: string
  markers: Marker[]
  menhirs: Menhir[]
  secrets: CampaignSecret[]
  locations: Location[]
  characters: Character[]
  replacements: Replacement[]
}

export interface StatusItem {
  id: number
  name: string
  checkboxCount: number
  note: string | null
  noteAt: number | null
  noteBoxes: string | null
  checkedBoxes: string
  campaignStatusId: number | null
}
