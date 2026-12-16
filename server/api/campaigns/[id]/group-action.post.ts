import { inCampaign, requireAutomation } from '~/server/utils/lock'
import { broadcast } from '~/server/utils/wsHub'
import { resolveLocation } from '~/utils/games'
import { automationOn } from '~/utils/automation'
import { trackLimit } from '~/utils/rules/day'
import { cleanCost, planCharacterAction, planExploreOnce, planGroupAction, planSharedAction, type GroupCost } from '~/utils/rules/group'
import { assertLinked } from '~/server/utils/travel'

// Action d'un personnage ou d'un groupe (livret p. 8 à 11), payée en une fois :
// { members: [id…], kind: 'explore' | 'travel' | 'other', to?, cost?, payers?: { idMembre: idPayeur } }
// Explorer et voyager coûtent 1 énergie par membre ; avec la règle maison 'exploreOnce', explorer en groupe
// coûte 1 énergie en tout, payée par `payer` (à défaut, celui qui a le plus d'énergie) ; 'other' prend le coût saisi (action de lieu,
// de personnage, menhir…), par membre. Avec `shares: { idMembre: coût }`, le coût n'est payé qu'une fois
// et réparti ainsi entre les membres (action de lieu en groupe). 'character' : action du plateau Personnage
// de `actor`, payée une fois selon `shares` ; `actor` paie lui-même au moins 1 énergie.
// Tout est appliqué d'un bloc, ou rien.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = (await readBody(event)) ?? {}
  const ids: number[] = Array.isArray(body.members) ? [...new Set<number>(body.members)] : []
  if (isNaN(campaignId) || !ids.length || !ids.every(Number.isInteger) || !['explore', 'travel', 'other', 'character'].includes(body.kind)) {
    throw createError({ statusCode: 400, statusMessage: 'Action invalide' })
  }
  const result = await inCampaign(campaignId, async (tx) => {
  const campaign = await tx.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { characters: true, replacements: true, boardTiles: true } })
  requireAutomation(campaign, 'group')
  const members = ids.map(id => campaign.characters.find(c => c.id === id))
  if (members.some(m => !m)) throw createError({ statusCode: 400, statusMessage: "Un personnage n'est pas de cette campagne" })
  const group = members.map(m => m!)

  // Un groupe, c'est un même lieu
  const resolve = (n: number | null) => (n === null ? null : resolveLocation(n, campaign.replacements))
  const place = resolve(group[0].locationNumber)
  if (group.some(m => resolve(m.locationNumber) !== place)) {
    throw createError({ statusCode: 400, statusMessage: 'Les membres du groupe doivent être dans le même lieu' })
  }
  if (automationOn(campaign, 'actions')) {
    const passed = group.find(m => m.passed)
    if (passed) throw createError({ statusCode: 400, statusMessage: `${passed.characterType} a passé : plus d'action avant demain` })
  }

  let cost: GroupCost
  let to: number | null = null
  if (body.kind === 'other' || body.kind === 'character') {
    try { cost = cleanCost(body.cost) } catch (e: any) { throw createError({ statusCode: 400, statusMessage: e.message }) }
  } else {
    cost = { energy: 1 }
    if (body.kind === 'travel') {
      if (!Number.isInteger(body.to)) throw createError({ statusCode: 400, statusMessage: 'Indiquez le lieu de destination' })
      to = resolve(body.to)!
      if (!Number.isInteger(to) || to < 1) throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
      // Comme pour un voyage seul : poser des pions qui ne sont pas (ou dont le lieu n'est pas) sur le plateau
      // est gratuit, et sans la règle du voyage le déplacement est libre
      const onBoard = place !== null && campaign.boardTiles.some(t => t.number === place)
      if (!onBoard || !automationOn(campaign, 'travel')) cost = {}
      else await assertLinked(campaign, place, to)
    }
  }

  const payers: Record<number, number> = {}
  for (const [k, v] of Object.entries(body.payers ?? {})) if (Number.isInteger(v)) payers[parseInt(k)] = v as number
  const sheet = group.map(m => ({ id: m.id, name: m.characterType, energy: m.energy, health: m.health, food: m.food, wealth: m.wealth, magic: m.magic, terror: m.terror }))
  const terrorMax = (id: number) => trackLimit(group.find(m => m.id === id)!.tracks, 'terror')
  let plan: ReturnType<typeof planGroupAction>
  let paidBy: string | null = null
  const shared = body.shares && typeof body.shares === 'object'
  if (body.kind === 'character' || (body.kind === 'other' && shared)) {
    const shares: Record<number, GroupCost> = {}
    try {
      for (const [k, v] of Object.entries(shared ? body.shares : {})) shares[parseInt(k)] = cleanCost(v)
    } catch (e: any) { throw createError({ statusCode: 400, statusMessage: e.message }) }
    plan = body.kind === 'character'
      ? planCharacterAction(sheet, cost, shares, body.actor, terrorMax)
      : planSharedAction(sheet, cost, shares, terrorMax)
  } else if (body.kind === 'explore' && group.length > 1 && automationOn(campaign, 'exploreOnce')) {
    if (body.payer !== undefined && body.payer !== null && !Number.isInteger(body.payer)) throw createError({ statusCode: 400, statusMessage: 'Payeur invalide' })
    const once = planExploreOnce(sheet, body.payer ?? null, terrorMax)
    if (once.ok) paidBy = sheet.find(m => m.id === once.payer)!.name
    plan = once
  } else plan = planGroupAction(sheet, cost, payers, terrorMax)
  if (!plan.ok) throw createError({ statusCode: 400, statusMessage: plan.error })

  const cap = automationOn(campaign, 'energyCap')
  const updated = []
  for (const a of plan.after) {
    const before = group.find(m => m.id === a.id)!
    // L'énergie ne dépasse jamais la santé : elle baisse avec elle
    const after = { ...a, energy: cap && before.tracks && a.energy > a.health ? Math.max(a.health, 0) : a.energy }
    // Seuls les compteurs qui changent sont écrits
    const data: Record<string, number> = {}
    for (const key of ['energy', 'health', 'food', 'wealth', 'magic', 'terror'] as const) if (after[key] !== before[key]) data[key] = after[key]
    if (to !== null) data.locationNumber = to
    updated.push(Object.keys(data).length ? await tx.character.update({ where: { id: a.id }, data }) : before)
  }
  return { characters: updated, cost, to, paidBy }
  })
  // Historique : l'entrée dit qui a payé l'exploration du groupe (règle maison)
  if (result.paidBy && event.context.history) event.context.history.label = `Exploration en groupe : 1 énergie payée par ${result.paidBy} (règle maison)`
  for (const c of result.characters) broadcast(campaignId, { type: 'character.updated', data: c })
  return result
})
