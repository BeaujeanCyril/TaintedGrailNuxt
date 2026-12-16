// Groupes de Tainted Grail (livret p. 11) : des personnages dans un même lieu agissent de concert.
// Chaque membre paie le coût de l'action ; un membre peut payer à la place d'un autre.
// Le livret ne laisse partager que l'Énergie et la Magie, et la Nourriture et la Richesse s'échangent
// librement dans un groupe : ces quatre-là passent donc au payeur. La Santé et la Terreur restent
// à chacun. Kings of Ruin a ses propres règles : ne pas les ajouter ici.

export const COST_KEYS = ['energy', 'health', 'food', 'wealth', 'magic', 'terror'] as const
export type CostKey = typeof COST_KEYS[number]
export type GroupCost = Partial<Record<CostKey, number>>

// Ce qu'un autre membre peut payer à votre place
export const PAYABLE_BY_OTHER: CostKey[] = ['energy', 'food', 'wealth', 'magic']
// Ce qui se donne entre personnages d'un même lieu, hors rencontre
export const GIFT_KEYS = ['food', 'wealth'] as const
export type GiftKey = typeof GIFT_KEYS[number]

export const COST_LABELS: Record<CostKey, string> = {
  energy: 'Énergie', health: 'Santé', food: 'Nourriture', wealth: 'Richesse', magic: 'Magie', terror: 'Terreur gagnée'
}

export interface GroupMember {
  id: number
  name: string
  energy: number; health: number; food: number; wealth: number; magic: number; terror: number
}

// Nettoie un coût reçu : entiers de 0 à 20, clés connues seulement
export function cleanCost(input: unknown): GroupCost {
  const cost: GroupCost = {}
  if (!input || typeof input !== 'object') return cost
  for (const key of COST_KEYS) {
    const v = (input as Record<string, unknown>)[key]
    if (v === undefined || v === null || v === 0) continue
    if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 20) throw new Error(`Coût invalide : ${COST_LABELS[key]}`)
    cost[key] = v as number
  }
  return cost
}

// Répartit le coût (par membre) : payers[id du membre] = id de celui qui paie pour lui (lui-même par défaut).
// Renvoie les nouvelles valeurs de chaque personnage touché, ou la raison du refus.
// La terreur est un gain : elle monte, sans dépasser `terrorMax(id)` quand la piste est connue.
export function planGroupAction(
  members: GroupMember[], cost: GroupCost, payers: Record<number, number> = {},
  terrorMax: (id: number) => number | null = () => null
): { ok: true; after: GroupMember[] } | { ok: false; error: string } {
  if (!members.length) return { ok: false, error: 'Choisissez au moins un personnage' }
  const after = new Map(members.map(m => [m.id, { ...m }]))
  for (const m of members) {
    const payer = after.get(payers[m.id] ?? m.id)
    if (!payer) return { ok: false, error: `Celui qui paie pour ${m.name} n'est pas dans le groupe` }
    const self = after.get(m.id)!
    for (const key of COST_KEYS) {
      const amount = cost[key] ?? 0
      if (!amount) continue
      if (key === 'terror') {
        const max = terrorMax(m.id)
        self.terror = max === null ? self.terror + amount : Math.min(self.terror + amount, Math.max(max, self.terror))
        continue
      }
      const who = PAYABLE_BY_OTHER.includes(key) ? payer : self
      who[key] -= amount
    }
  }
  for (const m of after.values()) {
    for (const key of COST_KEYS) {
      if (key !== 'terror' && m[key] < 0) {
        return { ok: false, error: `${m.name} ne peut pas payer : il manque ${-m[key]} en ${COST_LABELS[key]}` }
      }
    }
  }
  return { ok: true, after: [...after.values()] }
}

// Règle maison (utils/automation.ts, 'exploreOnce') : un groupe qui explore un lieu ne paie qu'1 Énergie
// en tout, par un seul de ses membres. Sans payeur désigné, celui qui a le plus d'Énergie.
// Le livret (p. 8) fait payer 1 Énergie à chaque membre : c'est planGroupAction.
export function defaultExplorePayer(members: Pick<GroupMember, 'id' | 'energy'>[]): number | null {
  return members.reduce<Pick<GroupMember, 'id' | 'energy'> | null>((best, m) => (!best || m.energy > best.energy ? m : best), null)?.id ?? null
}
export function planExploreOnce(
  members: GroupMember[], payer: number | null | undefined,
  terrorMax: (id: number) => number | null = () => null
): { ok: true; after: GroupMember[]; payer: number } | { ok: false; error: string } {
  if (!members.length) return { ok: false, error: 'Choisissez au moins un personnage' }
  const id = payer ?? defaultExplorePayer(members)!
  const who = members.find(m => m.id === id)
  if (!who) return { ok: false, error: "Celui qui paie l'exploration n'est pas dans le groupe" }
  if (who.energy < 1) return { ok: false, error: `${who.name} n'a plus d'énergie pour payer l'exploration du groupe` }
  const plan = planSharedAction(members, { energy: 1 }, { [id]: { energy: 1 } }, terrorMax)
  return plan.ok ? { ...plan, payer: id } : plan
}

// Action de lieu en groupe (livret p. 9) : le coût n'est payé qu'une seule fois, et les membres se le
// partagent à leur guise. shares[id du membre] = ce que ce membre paie ; le total doit faire le coût.
export function planSharedAction(
  members: GroupMember[], cost: GroupCost, shares: Record<number, GroupCost>,
  terrorMax: (id: number) => number | null = () => null
): { ok: true; after: GroupMember[] } | { ok: false; error: string } {
  if (!members.length) return { ok: false, error: 'Choisissez au moins un personnage' }
  for (const key of COST_KEYS) {
    const paid = members.reduce((sum, m) => sum + (shares[m.id]?.[key] ?? 0), 0)
    const due = cost[key] ?? 0
    if (paid !== due) return { ok: false, error: `${COST_LABELS[key]} : ${paid} réparti pour un coût de ${due}` }
  }
  // Chacun paie sa part, sans payeur : c'est le cas d'un coût par membre, avec un montant propre à chacun
  const after: GroupMember[] = []
  for (const m of members) {
    const one = planGroupAction([m], shares[m.id] ?? {}, {}, terrorMax)
    if (!one.ok) return one
    after.push(one.after[0])
  }
  return { ok: true, after }
}

// Action du plateau Personnage (livret p. 9) : seul son propriétaire l'utilise, le coût n'est payé
// qu'une fois, les autres membres du groupe peuvent l'aider à payer, mais il doit TOUJOURS payer
// lui-même au moins 1 Énergie. Seul, il paie tout : le coût doit donc compter au moins 1 Énergie.
export function planCharacterAction(
  members: GroupMember[], cost: GroupCost, shares: Record<number, GroupCost>, actor: number,
  terrorMax: (id: number) => number | null = () => null
): { ok: true; after: GroupMember[] } | { ok: false; error: string } {
  const owner = members.find(m => m.id === actor)
  if (!owner) return { ok: false, error: "Indiquez à qui est l'action de personnage" }
  const split = members.length === 1 ? { [actor]: cost } : shares
  if ((split[actor]?.energy ?? 0) < 1) {
    return { ok: false, error: `${owner.name} utilise son action de personnage : il doit payer lui-même au moins 1 Énergie` }
  }
  return planSharedAction(members, cost, split, terrorMax)
}
