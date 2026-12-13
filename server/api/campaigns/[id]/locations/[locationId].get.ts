import prisma from '~/server/utils/prisma'
import { getGame, resolveLocation } from '~/utils/games'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const locationId = parseInt(getRouterParam(event, 'locationId') || '')

  if (isNaN(campaignId) || isNaN(locationId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID invalide'
    })
  }

  const location = await prisma.location.findFirst({
    where: {
      id: locationId,
      campaignId
    },
    include: {
      entries: {
        orderBy: { number: 'asc' }
      }
    }
  })

  if (!location) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Lieu non trouve'
    })
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { replacements: true }
  })
  const game = getGame(campaign?.game)

  // Lieu retiré : indiquer où aller à la place
  let replacedBy: { number: number; id: number | null } | null = null
  if (game.hasReplacements && campaign) {
    const target = resolveLocation(location.number, campaign.replacements)
    if (target !== location.number) {
      const targetLocation = await prisma.location.findUnique({
        where: { campaignId_number: { campaignId, number: target } },
        select: { id: true }
      })
      replacedBy = { number: target, id: targetLocation?.id ?? null }
    }
  }

  return { ...location, game: game.id, replacedBy }
})
