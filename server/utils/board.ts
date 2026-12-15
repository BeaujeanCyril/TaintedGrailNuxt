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
// Chaque case vide du carré reçoit la carte qu'une carte voisine déjà posée désigne de ce côté.
// Une case que personne ne désigne reste vide : on ne devine pas une carte.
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

  // Une case vide du carré reçoit la carte qu'une voisine déjà posée désigne de ce côté, d'où
  // qu'elle soit : le lieu du menhir, une autre carte du carré, ou une carte juste en dehors.
  // On repasse tant qu'une carte vient d'être posée, car elle peut en désigner une autre.
  const expectedAt = (x: number, y: number) => {
    for (const d of DIRECTIONS) {
      const from = at(x - d.dx, y - d.dy)
      const neighbor = from && side(from.number, d.dx, d.dy)
      if (neighbor) return neighbor
    }
    return null
  }
  for (let pass = 0; pass < 8; pass++) {
    const before = tiles.length
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        await light(origin.x + dx, origin.y + dy, expectedAt(origin.x + dx, origin.y + dy))
      }
    }
    if (tiles.length === before) break
  }
  return changed
}
