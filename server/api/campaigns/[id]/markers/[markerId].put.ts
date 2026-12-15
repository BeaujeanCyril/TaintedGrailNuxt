import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { loadMenhirCampaign } from '~/server/utils/menhirs'
import { markerData } from '~/server/utils/markers'

// Modifie un précurseur ou un gardien : { name?, locationNumber? }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const markerId = parseInt(getRouterParam(event, 'markerId') || '')
  if (isNaN(markerId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  const campaign = await loadMenhirCampaign(campaignId)
  const data = markerData(await readBody(event), campaign.replacements)
  const { count } = await prisma.campaignMarker.updateMany({ where: { id: markerId, campaignId }, data })
  if (!count) throw createError({ statusCode: 404, statusMessage: 'Pion non trouvé' })
  broadcast(campaignId, { type: 'campaign.updated', data: {} })
  return prisma.campaignMarker.findUnique({ where: { id: markerId } })
})
