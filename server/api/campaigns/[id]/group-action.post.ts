import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { resolveLocation } from '~/utils/games'
import { automationOn } from '~/utils/automation'
import { trackLimit } from '~/utils/rules/day'
import { cleanCost, planGroupAction, type GroupCost } from '~/utils/rules/group'
import { assertLinked } from '~/server/utils/travel'

// Action d'un personnage ou d'un groupe (livret p. 8 à 11), payée en une fois :
// { members: [id…], kind: 'explore' | 'travel' | 'other', to?, cost?, payers?: { idMembre: idPayeur } }
// Explorer et voyager coûtent 1 énergie par membre ; 'other' prend le coût saisi (action de lieu,
// de personnage, menhir…), par membre. Tout est appliqué d'un bloc, ou rien.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = (await readBody(event)) ?? {}
  const ids: number[] = Array.isArray(body.members) ? [...new Set<number>(body.members)] : []
  if (isNaN(campaignId) || !ids.length || !ids.every(Number.isInteger) || !['explore', 'travel', 'other'].includes(body.kind)) {
    throw createError({ statusCode: 400, statusMessage: 'Action invalide' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, include: { characters: true, replacements: true, boardTiles: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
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
  if (body.kind === 'other') {
    try { cost = cleanCost(body.cost) } catch (e: any) { throw createError({ statusCode: 400, statusMessage: e.message }) }
  } else {
    cost = { energy: 1 }
    if (body.kind === 'travel') {
      if (!Number.isInteger(body.to)) throw createError({ statusCode: 400, statusMessage: 'Indiquez le lieu de destination' })
      to = resolve(body.to)!
      if (place === null) cost = {} // pas encore sur le plateau : on pose les pions, gratuitement
      else if (automationOn(campaign, 'travel')) await assertLinked(campaign, place, to)
    }
  }

  const payers: Record<number, number> = {}
  for (const [k, v] of Object.entries(body.payers ?? {})) if (Number.isInteger(v)) payers[parseInt(k)] = v as number
  const plan = planGroupAction(
    group.map(m => ({ id: m.id, name: m.characterType, energy: m.energy, health: m.health, food: m.food, wealth: m.wealth, magic: m.magic, terror: m.terror })),
    cost, payers, id => trackLimit(group.find(m => m.id === id)!.tracks, 'terror')
  )
  if (!plan.ok) throw createError({ statusCode: 400, statusMessage: plan.error })

  const cap = automationOn(campaign, 'energyCap')
  const updated = await prisma.$transaction(plan.after.map((a) => {
    const before = group.find(m => m.id === a.id)!
    // L'énergie ne dépasse jamais la santé : elle baisse avec elle
    const energy = cap && before.tracks && a.energy > a.health ? Math.max(a.health, 0) : a.energy
    return prisma.character.update({
      where: { id: a.id },
      data: { energy, health: a.health, food: a.food, wealth: a.wealth, magic: a.magic, terror: a.terror, ...(to !== null ? { locationNumber: to } : {}) }
    })
  }))
  for (const c of updated) broadcast(campaignId, { type: 'character.updated', data: c })
  return { characters: updated, cost, to }
})
