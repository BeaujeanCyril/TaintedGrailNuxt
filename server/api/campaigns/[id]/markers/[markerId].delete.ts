import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Retire un précurseur ou un gardien du plateau (gardien vaincu, précurseur parti)
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const markerId = parseInt(getRouterParam(event, 'markerId') || '')
  if (isNaN(campaignId) || isNaN(markerId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  const { count } = await prisma.campaignMarker.deleteMany({ where: { id: markerId, campaignId } })
  if (!count) throw createError({ statusCode: 404, statusMessage: 'Pion non trouvé' })
  broadcast(campaignId, { type: 'campaign.updated', data: {} })
  return { success: true }
})
