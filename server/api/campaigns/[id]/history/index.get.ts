import prisma from '~/server/utils/prisma'

// Les 200 dernières actions qui ont changé un compteur de personnage, la plus récente d'abord
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  if (isNaN(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  return prisma.campaignEvent.findMany({ where: { campaignId }, orderBy: { id: 'desc' }, take: 200 })
})
