import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { dialData } from '~/server/utils/dials'

// Change un cadran : sa valeur, son libellé, son type ou son lieu
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const dialId = parseInt(getRouterParam(event, 'dialId') || '')
  if (isNaN(campaignId) || isNaN(dialId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  const data = dialData(await readBody(event), false)
  const { count } = await prisma.campaignDial.updateMany({ where: { id: dialId, campaignId }, data })
  if (!count) throw createError({ statusCode: 404, statusMessage: 'Cadran non trouvé' })
  broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
  return prisma.campaignDial.findUnique({ where: { id: dialId } })
})
