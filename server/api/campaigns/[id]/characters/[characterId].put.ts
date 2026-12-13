import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, resolveLocation, pickStats } from '~/utils/games'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const body = await readBody(event)

  if (isNaN(campaignId) || isNaN(characterId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID invalide'
    })
  }

  // Verifier que le personnage existe et appartient a la campagne
  const existing = await prisma.character.findFirst({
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

  // Mettre a jour uniquement les champs fournis
  const character = await prisma.character.update({
    where: { id: characterId },
    data: {
      playerName: body.playerName?.trim() ?? existing.playerName,
      // Ressources, stats et caractéristiques : seulement celles fournies
      ...pickStats(body),
      // Position
      locationNumber
    }
  })

  broadcast(campaignId, { type: 'character.updated', data: character })
  return character
})
