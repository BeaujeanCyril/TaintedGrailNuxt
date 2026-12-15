import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Retire un cadran de la table
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const dialId = parseInt(getRouterParam(event, 'dialId') || '')
  if (isNaN(campaignId) || isNaN(dialId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  const { count } = await prisma.campaignDial.deleteMany({ where: { id: dialId, campaignId } })
  if (!count) throw createError({ statusCode: 404, statusMessage: 'Cadran non trouvé' })
  broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
  return { success: true }
})
