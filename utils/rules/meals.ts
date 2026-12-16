// Repas du crépuscule : qui mange, et qui paie la nourriture de chacun.
// Un personnage mange sa propre nourriture par défaut ; la table peut décider qu'un AUTRE paie pour lui
// (répartition stratégique des ressources), même si le mangeur en a encore. Le payeur perd la nourriture,
// le mangeur en profite (repos) sans conséquence de faim. Fonction pure : le serveur applique, l'écran prévisualise.
export interface MealChar { id: number; name: string; food: number }
export interface Meal { eaterId: number; payerId: number }

export type MealPlan =
  | { ok: true; meals: Meal[]; foodAfter: Map<number, number>; unfunded: number[] }
  | { ok: false; message: string; problems: MealProblem[] }

// Un payeur qui n'a pas de quoi payer tous les repas qu'on lui demande (l'écran en fait une phrase, le serveur un refus)
export interface MealProblem { payerId: number; payerName: string; owed: number; food: number; eaterNames: string[] }

// eaters : personnages qui veulent manger. payers : mangeur -> payeur (absent : il paie pour lui-même).
// Un mangeur sans nourriture et sans autre payeur n'est pas nourri (comme avant : pas de gain, pas de perte).
export function planMeals(chars: MealChar[], eaters: number[], payers: Record<number, number> = {}): MealPlan {
  const byId = new Map(chars.map(c => [c.id, c]))
  const meals: Meal[] = []
  const unfunded: number[] = []
  const owed = new Map<number, number>() // payeur -> repas à payer
  for (const eaterId of new Set(eaters)) {
    const eater = byId.get(eaterId)
    if (!eater) continue
    const payerId = payers[eaterId] ?? eaterId
    const payer = byId.get(payerId)
    if (!payer) return { ok: false, message: `Le payeur choisi pour ${eater.name} n'existe pas dans cette campagne`, problems: [] }
    if (payerId === eaterId && eater.food < 1) { unfunded.push(eaterId); continue }
    meals.push({ eaterId, payerId })
    owed.set(payerId, (owed.get(payerId) ?? 0) + 1)
  }
  const problems: MealProblem[] = []
  for (const [payerId, n] of owed) {
    const payer = byId.get(payerId)!
    if (n > payer.food) {
      const eaterNames = meals.filter(m => m.payerId === payerId).map(m => byId.get(m.eaterId)!.name)
      problems.push({ payerId, payerName: payer.name, owed: n, food: payer.food, eaterNames })
    }
  }
  if (problems.length) {
    const message = problems.map(q => `${q.payerName} n'a pas assez de nourriture : ${q.owed} repas à payer (${q.eaterNames.join(', ')}), ${q.food} disponible${q.food > 1 ? 's' : ''}`).join(' ; ')
    return { ok: false, message, problems }
  }
  const foodAfter = new Map(chars.map(c => [c.id, c.food - (owed.get(c.id) ?? 0)]))
  return { ok: true, meals, foodAfter, unfunded }
}
