// Historique d'une campagne : ce qui a changé sur les personnages à chaque action, pour repérer
// une erreur et pouvoir l'annuler. Un changement = un compteur d'un personnage, avant et après.
// Les statuts (case cochée ou décochée) et les cartes Secret (gagnée, perdue, passée à un autre) y entrent aussi.
import { CHARACTER_STATS, TRAITS, type CharacterStat } from '~/utils/games'

export interface HistoryChange {
  id: number          // personnage ; 0 = la campagne elle-même (partie de chapitre)
  name: string
  stat: CharacterStat | 'locationNumber' | 'chapterPart' | 'chapterSlices' | 'status' | 'secret' | 'roll'
  from: number | null // status et secret : 0 = pas détenu, 1 = détenu
  to: number | null
  chapter?: string    // pour chapterPart et chapterSlices : le chapitre concerné
  part?: number       // chapterSlices : la partie marquée jouée (0 → 1) ou non jouée (1 → 0)
  statusId?: number   // status : le statut, sa case, et son nombre de cases
  box?: number
  boxes?: number
  secret?: number     // secret : le numéro de la carte, et son détenteur avant et après (null = le groupe)
  fromOwnerId?: number | null
  toOwnerId?: number | null
  fromOwner?: string | null
  toOwner?: string | null
  at?: string         // secret perdu : la date où il avait été obtenu, pour la rendre à l'annulation
  // roll : un jet demandé par un verset (rien ne change dans la partie, l'annulation le marque seulement annulé)
  roll?: { kind: 'd6' | 'token'; die: number | null; face: string | null; bonus: number; bonusLabel: string; total: number | null; roller: string | null; band: string | null; place: string; manual: boolean }
}
// Familles de changements que le panneau d'historique sait masquer
export type HistoryKind = 'status' | 'secret' | 'other'
export const changeKind = (c: HistoryChange): HistoryKind => (c.stat === 'status' ? 'status' : c.stat === 'secret' ? 'secret' : 'other')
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
  if (c.stat === 'status') {
    const on = c.to === 1
    return c.boxes === 1 ? (on ? '✓ coché' : '○ décoché') : `case ${c.box} ${on ? '✓ cochée' : '○ décochée'}`
  }
  if (c.stat === 'secret') {
    const who = (name: string | null | undefined) => name ?? 'le groupe'
    if (c.from === 0) return `gagnée, détenue par ${who(c.toOwner)}`
    if (c.to === 0) return `perdue (était détenue par ${who(c.fromOwner)})`
    return `passe de ${who(c.fromOwner)} à ${who(c.toOwner)}`
  }
  if (c.stat === 'roll' && c.roll) {
    const r = c.roll
    const issue = r.band ? ` → issue « ${r.band} »` : ' → aucune tranche écrite ne le couvre'
    const how = r.manual ? ' (vrai dé)' : ''
    if (r.kind === 'token') return `cadran : ${r.face === 'skull' ? 'Crâne' : 'Graal'}${how}${r.band ? ` → issue « ${r.band} »` : ''}`
    const add = r.bonus ? ` ${r.bonus > 0 ? '+' : '−'} ${Math.abs(r.bonus)}${r.bonusLabel ? ` (${r.bonusLabel})` : ''}` : ''
    return `dé ${r.die}${add} = ${r.total}${how}${issue}`
  }
  if (c.stat === 'chapterSlices' && c.part) return `partie ${c.part} ${c.to === 1 ? '✓ jouée' : '○ non jouée'}`
  const show = (v: number | null) => (v === null ? '—' : String(v))
  const delta = c.stat !== 'locationNumber' && c.stat !== 'chapterPart' && c.stat !== 'chapterSlices' && c.from !== null && c.to !== null ? c.to - c.from : null
  return `${statLabel(c.stat)} ${show(c.from)} → ${show(c.to)}${delta === null ? '' : ` (${delta > 0 ? '+' : '−'}${Math.abs(delta)})`}`
}
