import { planMeals } from '../utils/rules/meals'
const chars = [{ id: 1, name: 'A', food: 2 }, { id: 2, name: 'B', food: 0 }, { id: 3, name: 'C', food: 1 }]
let fail = 0
const t = (name: string, ok: boolean) => { console.log(ok ? 'ok  ' : 'FAIL', name); if (!ok) fail++ }
let p = planMeals(chars, [1, 3]) as any
t('défaut = soi-même', p.ok && p.meals.every((m: any) => m.eaterId === m.payerId) && p.foodAfter.get(1) === 1 && p.foodAfter.get(3) === 0)
p = planMeals(chars, [3], { 3: 1 }) as any
t('A paie pour C (C en a encore)', p.ok && p.foodAfter.get(1) === 1 && p.foodAfter.get(3) === 1)
p = planMeals(chars, [2, 3], { 2: 1, 3: 1 }) as any
t('A paie pour B et C avec 2 nourritures', p.ok && p.foodAfter.get(1) === 0 && p.foodAfter.get(2) === 0)
p = planMeals(chars, [1, 2, 3], { 1: 3, 2: 3 }) as any
t('C (1 nourriture) ne peut pas payer pour A et B : refusé', !p.ok && /n'a pas assez/.test(p.message))
p = planMeals(chars, [2]) as any
t('mangeur sans nourriture, sans payeur : non nourri', p.ok && p.meals.length === 0 && p.unfunded[0] === 2)
p = planMeals(chars, [2], { 2: 1 }) as any
t('mangeur sans nourriture payé par un autre', p.ok && p.meals[0].payerId === 1 && p.foodAfter.get(2) === 0 && p.foodAfter.get(1) === 1)
p = planMeals(chars, [2], { 2: 99 }) as any
t('payeur inexistant refusé', !p.ok)
p = planMeals(chars, [1, 2], { 1: 3, 2: 1 }) as any
t('plusieurs payeurs différents', p.ok && p.foodAfter.get(3) === 0 && p.foodAfter.get(1) === 1)
p = planMeals(chars, [99]) as any
t('mangeur inconnu ignoré', p.ok && p.meals.length === 0)
// Cas du crépuscule : un seul payeur pour plusieurs mangeurs, au-delà de sa réserve
p = planMeals(chars, [1, 2], { 2: 3, 1: 3 }) as any
t('un payeur cumule trop : problème structuré', !p.ok && p.problems.length === 1 && p.problems[0].payerId === 3 && p.problems[0].owed === 2 && p.problems[0].food === 1 && p.problems[0].eaterNames.join() === 'A,B')
p = planMeals(chars, [1, 2, 3], { 1: 3, 2: 3, 3: 2 }) as any
t('plusieurs payeurs qui cumulent trop : tous listés', !p.ok && p.problems.length === 2 && p.problems.map((q: any) => q.payerId).sort().join() === '2,3')
p = planMeals(chars, [2, 3], { 2: 1, 3: 1 }) as any
t('exactement la réserve : pas de blocage', p.ok)
p = planMeals(chars, [2]) as any
t('mangeur sans nourriture et sans payeur : pas bloquant (non nourri)', p.ok && p.unfunded.length === 1)
p = planMeals(chars, [2], { 2: 99 }) as any
t('payeur inexistant : refus sans problème de réserve', !p.ok && p.problems.length === 0)
process.exit(fail ? 1 : 0)
