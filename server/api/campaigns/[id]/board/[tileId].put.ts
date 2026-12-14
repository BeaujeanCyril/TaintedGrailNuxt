import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { placeKnownNeighbors } from '~/server/utils/board'

// Dévoile une carte posée face cachée, ou la retourne : { revealed }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const tileId = parseInt(getRouterParam(event, 'tileId') || '')
  const body = await readBody(event)
  if (isNaN(campaignId) || isNaN(tileId) || typeof body?.revealed !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Demande invalide' })
  }
  const { count } = await prisma.boardTile.updateMany({ where: { id: tileId, campaignId }, data: { revealed: body.revealed } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Carte non trouvée sur le plateau' })
  }
  if (body.revealed) {
    const tile = await prisma.boardTile.findUnique({ where: { id: tileId }, include: { campaign: true } })
    if (tile) await placeKnownNeighbors(campaignId, tile.campaign.game, tile.number)
  }
  broadcast(campaignId, { type: 'board.updated', data: { id: tileId, revealed: body.revealed } })
  return { success: true }
})
