import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Retire un menhir du plateau
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const menhirId = parseInt(getRouterParam(event, 'menhirId') || '')
  if (isNaN(campaignId) || isNaN(menhirId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }

  const { count } = await prisma.menhir.deleteMany({ where: { id: menhirId, campaignId } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Menhir non trouvé' })
  }
  broadcast(campaignId, { type: 'menhir.deleted', data: { id: menhirId } })
  return { success: true }
})
