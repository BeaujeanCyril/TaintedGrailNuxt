import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const cardId = parseInt(getRouterParam(event, 'cardId') || '')
  if (isNaN(campaignId) || isNaN(characterId) || isNaN(cardId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }
  // La carte doit appartenir à un personnage de cette campagne
  const { count } = await prisma.traitCard.deleteMany({
    where: { id: cardId, characterId, character: { campaignId } }
  })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Carte non trouvée' })
  }
  broadcast(campaignId, { type: 'card.deleted', data: { id: cardId } })
  return { success: true }
})
