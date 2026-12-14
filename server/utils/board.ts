import prisma from '~/server/utils/prisma'
import { DIRECTIONS, NO_NEIGHBOR, effectiveSides, sameSpotNumbers, type LinkMap } from '~/utils/directions'

// Pose face cachée, autour d'une carte visible, les voisines dont on connaît déjà le numéro.
// Les côtés d'une carte sont notés une fois pour toutes (GameLocationLink, par jeu) : dans une
// nouvelle campagne, poser ou dévoiler une carte suffit donc à faire apparaître ses voisines.
// Les lieux retirés de la campagne sont pris en compte (voir effectiveSides).
// Une case déjà occupée ou une carte déjà posée ailleurs est laissée telle quelle.
export async function placeKnownNeighbors(campaignId: number, game: string, number: number) {
  const [tiles, replacements] = await Promise.all([
    prisma.boardTile.findMany({ where: { campaignId } }),
    prisma.locationReplacement.findMany({ where: { campaignId } })
  ])
  const origin = tiles.find(t => t.number === number)
  if (!origin || !origin.revealed) return

  const rows = await prisma.gameLocationLink.findMany({
    where: { game, number: { in: sameSpotNumbers(number, replacements) } }
  })
  const links: LinkMap = {}
  for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
  const sides = effectiveSides(number, links, replacements)

  for (const d of DIRECTIONS) {
    const neighbor = sides[d.key]
    if (!neighbor || neighbor === NO_NEIGHBOR) continue
    const x = origin.x + d.dx
    const y = origin.y + d.dy
    if (tiles.some(t => t.number === neighbor || (t.x === x && t.y === y))) continue
    tiles.push(await prisma.boardTile.create({ data: { campaignId, number: neighbor, x, y, revealed: false } }))
  }
}
