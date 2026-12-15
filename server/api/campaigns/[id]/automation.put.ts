import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Automatismes d'une campagne, que le groupe peut couper ou remettre en cours de partie :
// { autoWyrd?: boolean, autoDay?: boolean }. Rien d'autre ne change : aucune carte n'est retirée.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  if (isNaN(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })

  const data: { autoWyrd?: boolean; autoDay?: boolean } = {}
  for (const key of ['autoWyrd', 'autoDay'] as const) {
    if (body?.[key] === undefined) continue
    if (typeof body[key] !== 'boolean') throw createError({ statusCode: 400, statusMessage: 'Réglage invalide' })
    data[key] = body[key]
  }
  const { count } = await prisma.campaign.updateMany({ where: { id: campaignId }, data })
  if (!count) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  const updated = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, autoWyrd: true, autoDay: true } })
  broadcast(campaignId, { type: 'campaign.updated', data: updated })
  return updated
})
