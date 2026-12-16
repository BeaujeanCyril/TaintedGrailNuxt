// Règle maison « le groupe voyage ensemble » (utils/automation.ts, clé groupTravel) : déplacer un personnage
// déplace aussi tous ceux qui sont dans le même lieu. Chacun paie 1 énergie par pas (la carte coûte 1 par personne,
// livret p. 8). Qui ne peut pas payer reste sur place, séparé du groupe, jusqu'à ce qu'il le rejoigne seul.
// Un absent du lieu ne bouge pas, ne paie pas. Logique pure, partagée serveur / écran / tests.
// « A passé » n'entre pas ici : Cyril n'utilise pas cette mécanique.

export interface GroupTravelMember {
  id: number
  name: string
  energy: number
  locationNumber: number | null
}

export interface GroupTravelPlan {
  movers: GroupTravelMember[]
  stayers: { member: GroupTravelMember; reason: string }[]
}

// Les personnages réellement dans le lieu `from` (lieux remplacés résolus)
export function coLocated(members: GroupTravelMember[], from: number, resolve: (n: number) => number): GroupTravelMember[] {
  return members.filter(m => m.locationNumber !== null && resolve(m.locationNumber) === from)
}

// Qui part, qui reste. `cost` : énergie par personnage (0 pour un déplacement spécial).
export function planGroupTravel(together: GroupTravelMember[], cost: number): GroupTravelPlan {
  const movers: GroupTravelMember[] = []
  const stayers: GroupTravelPlan['stayers'] = []
  for (const m of together) {
    if (m.energy >= cost) movers.push(m)
    else stayers.push({ member: m, reason: `${m.name} n'a pas assez d'énergie (${m.energy} pour ${cost})` })
  }
  return { movers, stayers }
}

// Phrase de confirmation, par exemple « Dagan, Beor : 117 → 115 → 135, 2 énergie chacun. Ailei ne peut pas payer
// et reste au lieu 117, séparé du groupe. »
export function groupTravelSummary(plan: GroupTravelPlan, path: number[], cost: number, from: number): string {
  const names = plan.movers.map(m => m.name).join(', ')
  const route = path.join(' → ')
  const price = cost ? `, ${cost} énergie chacun` : ', sans coût'
  const left = plan.stayers.map(s => `${s.member.name} ne peut pas payer et reste au lieu ${from}, séparé du groupe.`).join(' ')
  return `${names} : ${route}${price}.${left ? ' ' + left : ''}`
}

// Séparés du groupe : le plus grand groupe de personnages au même lieu fait « le groupe » ; ceux qui sont
// ailleurs en sont détachés. Aucun détachement tant que deux groupes se valent (rien ne dit lequel est le groupe)
// ou que le groupe n'a qu'un seul membre.
export function detachedIds(members: GroupTravelMember[], resolve: (n: number) => number): Set<number> {
  const byPlace = new Map<number, GroupTravelMember[]>()
  for (const m of members) {
    if (m.locationNumber === null) continue
    const at = resolve(m.locationNumber)
    byPlace.set(at, [...(byPlace.get(at) ?? []), m])
  }
  const groups = [...byPlace.values()].sort((a, b) => b.length - a.length)
  if (groups.length < 2 || groups[0].length < 2 || groups[0].length === groups[1].length) return new Set()
  return new Set(groups.slice(1).flat().map(m => m.id))
}
