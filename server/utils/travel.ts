import prisma from '~/server/utils/prisma'
import { DIRECTIONS, effectiveSides, type LinkMap } from '~/utils/directions'

interface TravelCampaign {
  game: string
  replacements: { fromNumber: number; toNumber: number }[]
  boardTiles: { number: number; x: number; y: number }[]
}

// Livret p. 8 : on voyage vers un lieu voisin (jamais en diagonale) relié par une clé de direction.
// Refuse le voyage avec la raison ; `from` et `to` sont déjà résolus (lieux remplacés).
export async function assertLinked(campaign: TravelCampaign, from: number, to: number) {
  const fromTile = campaign.boardTiles.find(t => t.number === from)
  const toTile = campaign.boardTiles.find(t => t.number === to)
  if (!fromTile || !toTile) throw createError({ statusCode: 400, statusMessage: `Le lieu ${toTile ? from : to} n'est pas sur le plateau` })
  const step = DIRECTIONS.find(d => fromTile.x + d.dx === toTile.x && fromTile.y + d.dy === toTile.y)
  if (!step) throw createError({ statusCode: 400, statusMessage: `Voyage impossible : ${to} n'est pas voisin de ${from} (pas de diagonale)` })
  const rows = await prisma.gameLocationLink.findMany({ where: { game: campaign.game } })
  const links: LinkMap = {}
  for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
  const linked = effectiveSides(from, links, campaign.replacements)[step.key] === to
    || effectiveSides(to, links, campaign.replacements)[step.opposite] === from
  if (!linked) throw createError({ statusCode: 400, statusMessage: `Voyage impossible : aucune clé de direction ne relie ${from} et ${to}` })
}
