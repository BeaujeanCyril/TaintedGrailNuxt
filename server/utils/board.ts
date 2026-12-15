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

// Un menhir actif éclaire son lieu et les huit qui l'entourent (utils/rules/wyrd.ts) : ces neuf
// cartes sont donc en jeu, face visible, même si on ne les avait pas encore posées ou dévoilées.
// Les voisines directes viennent des côtés du lieu du menhir ; celles des coins, des côtés de ces
// voisines. Un côté inconnu laisse sa case vide : on ne devine pas une carte.
// Renvoie vrai si le plateau a changé.
export async function lightAround(campaignId: number, game: string, number: number) {
  const [tiles, replacements, rows] = await Promise.all([
    prisma.boardTile.findMany({ where: { campaignId } }),
    prisma.locationReplacement.findMany({ where: { campaignId } }),
    prisma.gameLocationLink.findMany({ where: { game } })
  ])
  const origin = tiles.find(t => t.number === number)
  if (!origin) return false

  const links: LinkMap = {}
  for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
  const at = (x: number, y: number) => tiles.find(t => t.x === x && t.y === y)
  const side = (from: number, dx: number, dy: number) => {
    const d = DIRECTIONS.find(k => k.dx === dx && k.dy === dy)!
    const neighbor = effectiveSides(from, links, replacements)[d.key]
    return neighbor && neighbor !== NO_NEIGHBOR ? neighbor : null
  }
  let changed = false
  // Met une carte face visible sur une case : celle qui y est déjà, sinon celle qu'on attend là
  const light = async (x: number, y: number, expected: number | null) => {
    const here = at(x, y)
    if (here) {
      if (!here.revealed) {
        await prisma.boardTile.update({ where: { id: here.id }, data: { revealed: true } })
        here.revealed = true
        changed = true
      }
      return
    }
    if (!expected || tiles.some(t => t.number === expected)) return // inconnue, ou déjà posée ailleurs
    tiles.push(await prisma.boardTile.create({ data: { campaignId, number: expected, x, y, revealed: true } }))
    changed = true
  }

  await light(origin.x, origin.y, null)
  for (const d of DIRECTIONS) await light(origin.x + d.dx, origin.y + d.dy, side(number, d.dx, d.dy))
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      // Le coin se lit depuis la voisine de gauche ou de droite, sinon depuis celle du haut ou du bas
      const beside = at(origin.x + dx, origin.y)
      const above = at(origin.x, origin.y + dy)
      const expected = (beside && side(beside.number, 0, dy)) || (above && side(above.number, dx, 0)) || null
      await light(origin.x + dx, origin.y + dy, expected)
    }
  }
  return changed
}
