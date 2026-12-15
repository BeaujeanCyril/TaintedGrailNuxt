// Progression d'un personnage de Tainted Grail (livret p. 12) : ce que coûte un point de
// caractéristique. Le prix dépend du total de la paire opposée, une fois le point acheté.
import type { TraitKey } from '~/utils/games'

export const TRAIT_PAIRS: [TraitKey, TraitKey][] = [
  ['aggression', 'empathy'],
  ['courage', 'caution'],
  ['pragmatism', 'spirituality']
]
// 1er point de la paire : 2 Exp, 2e : 4, 3e : 6, 4e : 8, 5e et suivants : 10
const COSTS = [2, 4, 6, 8, 10]
// Une carte Combat ou Diplomatie ajoutée au paquet
export const DECK_CARD_COST = 2

export function oppositeTrait(key: TraitKey): TraitKey {
  const pair = TRAIT_PAIRS.find(p => p.includes(key))!
  return pair[0] === key ? pair[1] : pair[0]
}

// Coût en expérience du prochain point de cette caractéristique
export function traitCost(traits: Partial<Record<TraitKey, number>>, key: TraitKey): number {
  const total = (traits[key] ?? 0) + (traits[oppositeTrait(key)] ?? 0) + 1
  return COSTS[Math.min(total, COSTS.length) - 1]
}
