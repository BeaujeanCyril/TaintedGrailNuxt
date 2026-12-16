import { inCampaign } from '~/server/utils/lock'
import { broadcast } from '~/server/utils/wsHub'
import { resolveLocation } from '~/utils/games'
import { assertLinked, planTravel, routeBetween } from '~/server/utils/travel'
import { coLocated, groupTravelSummary, planGroupTravel, type GroupTravelMember } from '~/utils/rules/groupTravel'
import { automationOn } from '~/utils/automation'

// Voyage d'un personnage vers un lieu du plateau : { to }. Livret p. 8 : 1 énergie, vers un lieu
// relié par une clé de direction, jamais en diagonale. Poser un personnage qui n'est pas encore sur
// le plateau est gratuit. { free: true } : déplacement spécial, sans coût ni contrôle (effet de jeu).
// Lieu non voisin : le plus court chemin sur les cartes posées, 1 énergie par pas (règle du Wyrd comprise, voir
// planTravel). Sans { confirmed: true }, un trajet de plus d'un pas n'est pas appliqué : on renvoie
// { needsConfirm, path, cost } pour que l'écran le montre avant.
// { group: true } avec la règle maison « le groupe voyage ensemble » (groupTravel) : tous les personnages du même
// lieu partent, chacun paie son énergie ; qui ne peut pas payer reste sur place, séparé (utils/rules/groupTravel.ts).
// Même transaction, donc un seul événement d'historique et une seule annulation pour tout le groupe.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const body = await readBody(event)
  if (isNaN(campaignId) || isNaN(characterId) || !Number.isInteger(body?.to)) {
    throw createError({ statusCode: 400, statusMessage: 'Voyage invalide' })
  }
  if (!Number.isInteger(body.to) || body.to < 1) throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  const result = await inCampaign(campaignId, async (tx) => {
  const character = await tx.character.findFirst({
    where: { id: characterId, campaignId },
    include: { campaign: { include: { replacements: true, boardTiles: true, menhirs: true, characters: true } } }
  })
  if (!character) throw createError({ statusCode: 404, statusMessage: 'Personnage non trouvé' })
  const { campaign } = character
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)
  const to = resolve(body.to)
  const from = character.locationNumber ? resolve(character.locationNumber) : null
  const fromTile = from === null ? null : campaign.boardTiles.find(t => t.number === from) ?? null

  // ----- le groupe voyage ensemble -----
  if (body.group === true && automationOn(campaign, 'groupTravel') && from !== null) {
    const together: GroupTravelMember[] = coLocated(
      campaign.characters.map(c => ({ id: c.id, name: c.characterType, energy: c.energy, locationNumber: c.locationNumber })), from, resolve
    )
    if (!together.some(m => m.id === characterId)) throw createError({ statusCode: 400, statusMessage: 'Personnage absent du lieu de départ' })
    const priced = automationOn(campaign, 'travel') && body.free !== true && fromTile !== null && from !== to
    const path = priced ? await routeBetween(campaign, from, to) : [from, to]
    const cost = priced ? path.length - 1 : 0
    const plan = planGroupTravel(together, cost)
    if (!plan.movers.length) {
      throw createError({ statusCode: 400, statusMessage: `Personne ne peut payer ${cost} énergie pour ce voyage : ${plan.stayers.map(s => s.reason).join(' ; ')}` })
    }
    const view = {
      path, cost,
      summary: groupTravelSummary(plan, path, cost, from),
      movers: plan.movers.map(m => ({ id: m.id, name: m.name })),
      stayers: plan.stayers.map(s => ({ id: s.member.id, name: s.member.name, reason: s.reason }))
    }
    // Spécial (free) : déjà confirmé à l'écran. Sinon, toujours montrer qui part et qui reste avant de payer
    if (body.confirmed !== true && body.free !== true) return { needsConfirm: true as const, group: true as const, ...view }
    const updated = []
    for (const m of plan.movers) {
      updated.push(await tx.character.update({ where: { id: m.id }, data: { locationNumber: to, ...(cost ? { energy: m.energy - cost } : {}) } }))
    }
    return { group: true as const, ...view, characters: updated }
  }

  let cost = 0
  let routePath: number[] | null = null
  if (automationOn(campaign, 'travel') && body.free !== true && fromTile && from !== to) {
    let path: number[] = [from!, to]
    try {
      await assertLinked(campaign, from!, to)
    } catch (e) {
      // Pas un voisin relié : un trajet de plusieurs pas est possible s'il existe ; sinon le refus d'origine
      try { path = await planTravel(campaign, from!, to) } catch (planError: any) {
        if (planError?.statusMessage?.includes('Wyrd') || planError?.statusMessage?.includes('au-delà')) throw planError
        throw e
      }
    }
    cost = path.length - 1
    if (automationOn(campaign, 'actions') && character.passed) {
      throw createError({ statusCode: 400, statusMessage: `${character.characterType} a passé : plus d'action avant demain` })
    }
    if (character.energy < cost) {
      throw createError({ statusCode: 400, statusMessage: cost === 1 ? `${character.characterType} n'a plus d'énergie pour voyager` : `${character.characterType} n'a pas assez d'énergie : ${path.join(' → ')} coûte ${cost}, il lui en reste ${character.energy}` })
    }
    if (cost > 1 && body.confirmed !== true) return { needsConfirm: true as const, path, cost }
    routePath = path
  }
  const updated = await tx.character.update({ where: { id: characterId }, data: { locationNumber: to, ...(cost ? { energy: character.energy - cost } : {}) } })
  return { ...updated, cost, ...(routePath && routePath.length > 2 ? { path: routePath } : {}) }
  })
  if ('needsConfirm' in result) return result
  if ('group' in result) {
    for (const c of result.characters) broadcast(campaignId, { type: 'character.updated', data: c })
    if (event.context.history) event.context.history.label = `Voyage du groupe : ${result.path.join(' → ')} (${result.movers.map(m => m.name).join(', ')})`
    return result
  }
  broadcast(campaignId, { type: 'character.updated', data: result })
  return result
})
