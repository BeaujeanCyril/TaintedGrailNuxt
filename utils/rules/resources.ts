// Limite des ressources de Tainted Grail (livret 2.0, p. 10) : un personnage ne transporte pas plus
// de 20 unités de chaque ressource, l'Expérience exceptée. L'excédent se donne à un personnage du
// même lieu ou se défausse. Levier « resourceCap » (utils/automation.ts). Kings of Ruin : non concerné.
export const RESOURCE_CAP = 20
export const CAPPED_RESOURCES = ['food', 'wealth', 'magic', 'reputation'] as const

export const isCapped = (key: string): boolean => (CAPPED_RESOURCES as readonly string[]).includes(key)

// Valeur retenue après un gain : plafonnée à 20, sans rabaisser un compteur déjà au-dessus
export function capResource(before: number, after: number): number {
  return after > RESOURCE_CAP ? Math.max(RESOURCE_CAP, Math.min(before, after)) : after
}
