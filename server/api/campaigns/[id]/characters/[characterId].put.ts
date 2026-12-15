import { inCampaign } from '~/server/utils/lock'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, resolveLocation, pickStats } from '~/utils/games'
import { trackLimit } from '~/utils/rules/day'
import { automationOn } from '~/utils/automation'
import { capResource, isCapped } from '~/utils/rules/resources'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const body = (await readBody(event)) ?? {}

  if (isNaN(campaignId) || isNaN(characterId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID invalide'
    })
  }

  // Verifier que le personnage existe et appartient a la campagne
  if (body.locationNumber !== undefined && body.locationNumber !== null && (!Number.isInteger(body.locationNumber) || body.locationNumber < 1)) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  }
  const character = await inCampaign(campaignId, async (tx) => {
  const existing = await tx.character.findFirst({
    where: { id: characterId, campaignId },
    include: { campaign: { include: { replacements: true } } }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Personnage non trouve'
    })
  }

  // Un lieu retiré mène toujours à son remplaçant
  let locationNumber = body.locationNumber !== undefined ? body.locationNumber : existing.locationNumber
  if (typeof locationNumber === 'number' && getGame(existing.campaign.game).hasReplacements) {
    locationNumber = resolveLocation(locationNumber, existing.campaign.replacements)
  }

  // Une piste ne dépasse pas sa dernière case (pistes figées sur le personnage)
  const stats = pickStats(body)
  const resourceCap = automationOn(existing.campaign, 'resourceCap')
  for (const [key, value] of Object.entries(stats)) {
    const limit = trackLimit(existing.tracks, key)
    if (limit !== null && value > limit) (stats as Record<string, number>)[key] = limit
    // Limite de 20 par ressource (règle 2.0), sans rabaisser un compteur déjà au-dessus
    if (resourceCap && isCapped(key)) (stats as Record<string, number>)[key] = capResource((existing as unknown as Record<string, number>)[key], (stats as Record<string, number>)[key])
    // Aucun compteur ne descend sous 0
    if ((stats as Record<string, number>)[key] < 0) (stats as Record<string, number>)[key] = 0
  }

  // L'énergie ne dépasse jamais la santé : elle baisse avec elle (si le groupe n'a pas coupé la règle)
  if (existing.tracks && automationOn(existing.campaign, 'energyCap') && ('energy' in stats || 'health' in stats)) {
    const health = stats.health ?? existing.health
    const energy = stats.energy ?? existing.energy
    if (energy > health) stats.energy = Math.max(health, 0)
  }

  // Mettre a jour uniquement les champs fournis
  return tx.character.update({
    where: { id: characterId },
    data: {
      playerName: (typeof body.playerName === 'string' && body.playerName.trim()) || existing.playerName,
      // Ressources, stats et caractéristiques : seulement celles fournies
      ...stats,
      // Position
      locationNumber
    }
  })
  })

  broadcast(campaignId, { type: 'character.updated', data: character })
  return character
})
