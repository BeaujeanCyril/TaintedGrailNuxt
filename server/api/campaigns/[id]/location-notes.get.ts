import prisma from '~/server/utils/prisma'

// Notes libres du groupe sur un lieu (celles du champ « Notes sur le lieu »), pour savoir ce qui est déjà noté.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const number = parseInt(String(getQuery(event).location ?? ''))
  if (isNaN(campaignId) || isNaN(number)) throw createError({ statusCode: 400, statusMessage: 'Campagne ou lieu invalide' })
  const location = await prisma.location.findUnique({
    where: { campaignId_number: { campaignId, number } },
    select: { notes: true }
  })
  return { notes: location?.notes ?? '' }
})
