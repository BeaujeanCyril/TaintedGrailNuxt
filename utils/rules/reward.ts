// Récompenses et pertes reportées à la main (Tainted Grail) : la rencontre se joue sur la table,
// seuls ses effets sur les compteurs sont saisis ici. Un montant négatif est une perte.
import { trackLimit } from '~/utils/rules/day'
import { capResource, isCapped } from '~/utils/rules/resources'

export const GAIN_KEYS = ['food', 'wealth', 'magic', 'reputation', 'experience', 'energy', 'health', 'terror'] as const
export type GainKey = typeof GAIN_KEYS[number]
export type Gains = Partial<Record<GainKey, number>>

export const GAIN_LABELS: Record<GainKey, string> = {
  food: 'Nourriture', wealth: 'Richesse', magic: 'Magie', reputation: 'Réputation', experience: 'Expérience',
  energy: 'Énergie', health: 'Santé', terror: 'Terreur'
}

// Nettoie des montants reçus : entiers de -20 à 20, clés connues seulement
export function cleanGains(input: unknown): Gains {
  const gains: Gains = {}
  if (!input || typeof input !== 'object') return gains
  for (const key of GAIN_KEYS) {
    const v = (input as Record<string, unknown>)[key]
    if (v === undefined || v === null || v === 0 || v === '') continue
    if (!Number.isInteger(v) || Math.abs(v as number) > 20) throw new Error(`Montant invalide : ${GAIN_LABELS[key]}`)
    gains[key] = v as number
  }
  return gains
}

// Nouvelles valeurs d'un personnage : rien ne descend sous 0, une piste ne dépasse pas sa dernière case
// (un compteur déjà au-dessus n'est pas rabaissé), l'énergie suit la santé si `energyCap`, et les
// ressources s'arrêtent à 20 si `resourceCap` (utils/rules/resources.ts).
export function applyGains<T extends Record<GainKey, number>>(c: T, gains: Gains, tracks: unknown, energyCap: boolean, resourceCap = false): Record<GainKey, number> {
  const after = {} as Record<GainKey, number>
  for (const key of GAIN_KEYS) {
    let value = Math.max(c[key] + (gains[key] ?? 0), 0)
    const limit = trackLimit(tracks, key)
    if (limit !== null && value > limit) value = Math.max(limit, Math.min(c[key], value))
    if (resourceCap && isCapped(key)) value = capResource(c[key], value)
    after[key] = value
  }
  if (energyCap && tracks && after.energy > after.health) after.energy = after.health
  return after
}
