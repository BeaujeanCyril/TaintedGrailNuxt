import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Retire une carte du plateau (le lieu lui-même et ses notes ne sont pas touchés)
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const tileId = parseInt(getRouterParam(event, 'tileId') || '')
  if (isNaN(campaignId) || isNaN(tileId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }
  const { count } = await prisma.boardTile.deleteMany({ where: { id: tileId, campaignId } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Carte non trouvée sur le plateau' })
  }
  broadcast(campaignId, { type: 'board.updated', data: { id: tileId } })
  return { success: true }
})
