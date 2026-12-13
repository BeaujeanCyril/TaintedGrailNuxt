import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const replacementId = parseInt(getRouterParam(event, 'replacementId') || '')

  if (isNaN(campaignId) || isNaN(replacementId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }

  const { count } = await prisma.locationReplacement.deleteMany({
    where: { id: replacementId, campaignId }
  })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Lieu retiré non trouvé' })
  }

  broadcast(campaignId, { type: 'replacement.deleted', data: { id: replacementId } })
  return { success: true }
})
