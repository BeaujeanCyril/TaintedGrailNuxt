import prisma from '~/server/utils/prisma'
import { DIRECTIONS } from '~/utils/directions'

// Pose face cachée, autour d'une carte visible, les voisines dont on connaît déjà le numéro.
// Les côtés d'une carte sont notés une fois pour toutes (GameLocationLink, par jeu) : dans une
// nouvelle campagne, poser ou dévoiler une carte suffit donc à faire apparaître ses voisines.
// Une case déjà occupée ou une carte déjà posée ailleurs est laissée telle quelle.
export async function placeKnownNeighbors(campaignId: number, game: string, number: number) {
  const tiles = await prisma.boardTile.findMany({ where: { campaignId } })
  const origin = tiles.find(t => t.number === number)
  if (!origin || !origin.revealed) return
  const links = await prisma.gameLocationLink.findMany({ where: { game, number, neighbor: { gt: 0 } } })
  for (const link of links) {
    const d = DIRECTIONS.find(x => x.key === link.direction)
    if (!d) continue
    const x = origin.x + d.dx
    const y = origin.y + d.dy
    if (tiles.some(t => t.number === link.neighbor || (t.x === x && t.y === y))) continue
    tiles.push(await prisma.boardTile.create({ data: { campaignId, number: link.neighbor, x, y, revealed: false } }))
  }
}
