import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Action « une fois par jour » d'un lieu : { number, used }. La liste est vidée à l'aube.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  if (isNaN(campaignId) || !Number.isInteger(body?.number) || typeof body?.used !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Demande invalide' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { usedActions: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  const without = campaign.usedActions.filter(n => n !== body.number)
  const usedActions = body.used ? [...without, body.number] : without
  await prisma.campaign.update({ where: { id: campaignId }, data: { usedActions } })
  broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId, usedActions } })
  return { usedActions }
})
