import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { DIRECTIONS, sameSpotNumbers } from '~/utils/directions'

// Retire une carte du plateau (le lieu lui-même et ses notes ne sont pas touchés).
// Avec ?unlink=1, la carte avait été liée par erreur : on efface aussi, chez ses voisines
// posées, le côté qui la désignait (et la clé inverse), pour qu'elle ne revienne pas.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const tileId = parseInt(getRouterParam(event, 'tileId') || '')
  if (isNaN(campaignId) || isNaN(tileId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }
  const tile = await prisma.boardTile.findFirst({
    where: { id: tileId, campaignId },
    include: { campaign: { include: { replacements: true, boardTiles: true } } }
  })
  if (!tile) {
    throw createError({ statusCode: 404, statusMessage: 'Carte non trouvée sur le plateau' })
  }

  if (getQuery(event).unlink) {
    const { game, replacements, boardTiles } = tile.campaign
    const removed = sameSpotNumbers(tile.number, replacements)
    for (const d of DIRECTIONS) {
      // La voisine dont le côté d mène à la carte retirée
      const source = boardTiles.find(t => t.x === tile.x - d.dx && t.y === tile.y - d.dy)
      if (!source) continue
      const sources = sameSpotNumbers(source.number, replacements)
      await prisma.gameLocationLink.deleteMany({
        where: { game, number: { in: sources }, direction: d.key, neighbor: { in: removed } }
      })
      await prisma.gameLocationLink.deleteMany({
        where: { game, number: { in: removed }, direction: d.opposite, neighbor: { in: sources } }
      })
    }
  }

  await prisma.boardTile.delete({ where: { id: tileId } })
  broadcast(campaignId, { type: 'board.updated', data: { id: tileId } })
  if (getQuery(event).unlink) broadcast(campaignId, { type: 'links.updated', data: { number: tile.number } })
  return { success: true }
})
