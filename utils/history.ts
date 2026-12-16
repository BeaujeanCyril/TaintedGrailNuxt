// Historique d'une campagne : ce qui a changé sur les personnages à chaque action, pour repérer
// une erreur et pouvoir l'annuler. Un changement = un compteur d'un personnage, avant et après.
import { CHARACTER_STATS, TRAITS, type CharacterStat } from '~/utils/games'

export interface HistoryChange {
  id: number          // personnage ; 0 = la campagne elle-même (partie de chapitre)
  name: string
  stat: CharacterStat | 'locationNumber' | 'chapterPart' | 'chapterSlices'
  from: number | null
  to: number | null
  chapter?: string    // pour chapterPart et chapterSlices : le chapitre concerné
}
// Changement qui porte sur la campagne et non sur un personnage
export const CAMPAIGN_CHANGE_ID = 0
export interface HistoryEvent {
  id: number
  createdAt: string
  label: string
  changes: HistoryChange[]
  undoneAt: string | null
}

const LABELS: Record<string, string> = {
  energy: 'Énergie', health: 'Santé', terror: 'Terreur',
  food: 'Nourriture', wealth: 'Richesse', reputation: 'Réputation', magic: 'Magie',
  experience: 'Expérience', prosperity: 'Prospérité', locationNumber: 'Lieu', chapterPart: 'Partie en cours', chapterSlices: 'Parties terminées',
  ...Object.fromEntries(TRAITS.map(t => [t.key, t.label]))
}
export const statLabel = (stat: string) => LABELS[stat] ?? stat
export const HISTORY_STATS = [...CHARACTER_STATS, 'locationNumber'] as const

// « Énergie 5 → 4 (−1) » ; pour un lieu, pas d'écart
export function describeChange(c: HistoryChange): string {
  const show = (v: number | null) => (v === null ? '—' : String(v))
  const delta = c.stat !== 'locationNumber' && c.stat !== 'chapterPart' && c.stat !== 'chapterSlices' && c.from !== null && c.to !== null ? c.to - c.from : null
  return `${statLabel(c.stat)} ${show(c.from)} → ${show(c.to)}${delta === null ? '' : ` (${delta > 0 ? '+' : '−'}${Math.abs(delta)})`}`
}
