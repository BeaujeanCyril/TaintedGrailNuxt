import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { placeKnownNeighbors } from '~/server/utils/board'
import { resolveLocation } from '~/utils/games'

// Pose une carte Lieu sur le plateau, ou la déplace si elle y est déjà : { number, x, y, revealed? }
// Une carte posée à la main arrive face visible, sauf demande contraire.
const LIMIT = 50

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const { x, y } = body ?? {}
  let number = body?.number

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }
  if (!Number.isInteger(number) || number < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  }
  if (!Number.isInteger(x) || !Number.isInteger(y) || Math.abs(x) > LIMIT || Math.abs(y) > LIMIT) {
    throw createError({ statusCode: 400, statusMessage: 'Emplacement invalide' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, include: { replacements: true } })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  // Un lieu retiré : c'est son remplaçant qu'on pose
  number = resolveLocation(number, campaign.replacements)

  const occupant = await prisma.boardTile.findUnique({ where: { campaignId_x_y: { campaignId, x, y } } })
  if (occupant && occupant.number !== number) {
    throw createError({ statusCode: 400, statusMessage: `Cet emplacement est déjà occupé par le lieu ${occupant.number}` })
  }

  const tile = await prisma.boardTile.upsert({
    where: { campaignId_number: { campaignId, number } },
    create: { campaignId, number, x, y, revealed: body.revealed !== false },
    update: { x, y }
  })
  await placeKnownNeighbors(campaignId, campaign.game, number)
  broadcast(campaignId, { type: 'board.updated', data: tile })
  return tile
})
