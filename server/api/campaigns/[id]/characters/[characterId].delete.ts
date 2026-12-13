import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { MIN_CHARACTERS } from '~/utils/games'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')

  if (isNaN(campaignId) || isNaN(characterId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID invalide'
    })
  }

  // Verifier que le personnage existe et appartient a la campagne
  const existing = await prisma.character.findFirst({
    where: { id: characterId, campaignId }
  })

  if (!existing) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Personnage non trouve'
    })
  }

  // Une équipe garde toujours au moins deux personnages, même joués par une seule personne
  const count = await prisma.character.count({ where: { campaignId } })
  if (count <= MIN_CHARACTERS) {
    throw createError({
      statusCode: 400,
      statusMessage: `Une équipe garde au moins ${MIN_CHARACTERS} personnages`
    })
  }

  await prisma.character.delete({
    where: { id: characterId }
  })

  broadcast(campaignId, { type: 'character.deleted', data: { id: characterId } })
  return { success: true }
})
