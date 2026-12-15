import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { dialData } from '~/server/utils/dials'

// Pose un cadran : { kind: 'time' | 'quest', label, value, locationNumber? }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  if (isNaN(campaignId) || !await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true } })) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  const data = dialData(await readBody(event), true)
  const dial = await prisma.campaignDial.create({ data: { kind: 'time', label: '', value: 1, ...data, campaignId } })
  broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
  return dial
})
