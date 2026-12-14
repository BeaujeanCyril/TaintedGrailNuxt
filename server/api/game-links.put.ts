import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { isGameId, resolveLocation } from '~/utils/games'
import { DIRECTIONS, NO_NEIGHBOR } from '~/utils/directions'
import { placeKnownNeighbors } from '~/server/utils/board'

// Enregistre les clés de direction d'une carte Lieu :
//   { game, number, links: { N: 102, NE: 0, E: null... }, campaignId? }
// Par côté : un numéro, 0 (pas de carte de ce côté) ou null (on ne sait pas encore).
// Le voisin reçoit la clé inverse s'il n'en a pas : si 102 est à droite de 101, 101 est à gauche de 102.
// Avec campaignId, les voisines pas encore sur le plateau y sont posées face cachée, à leur place.
// Corriger ou effacer un côté défait ce qu'il avait entraîné : la clé inverse du voisin, et la
// carte posée face cachée à cet endroit (une carte déjà dévoilée n'est jamais retirée d'office).
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { game, number, links } = body ?? {}
  if (!isGameId(game)) {
    throw createError({ statusCode: 400, statusMessage: 'Jeu inconnu' })
  }
  if (!Number.isInteger(number) || number < 1 || !links || typeof links !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu ou clés invalides' })
  }
  const given = DIRECTIONS.filter(d => d.key in links)
  for (const d of given) {
    const v = links[d.key]
    if (v !== null && (!Number.isInteger(v) || v < 0 || v === number)) {
      throw createError({ statusCode: 400, statusMessage: `Clé de direction invalide (${d.label.toLowerCase()})` })
    }
  }
  const numbers = given.map(d => links[d.key]).filter((v: number | null) => v)
  if (new Set(numbers).size !== numbers.length) {
    throw createError({ statusCode: 400, statusMessage: 'Le même lieu ne peut pas être sur deux côtés' })
  }

  const replaced: { direction: typeof DIRECTIONS[number]; neighbor: number }[] = []
  for (const d of given) {
    const neighbor: number | null = links[d.key]
    const before = await prisma.gameLocationLink.findUnique({
      where: { game_number_direction: { game, number, direction: d.key } }
    })
    if (before && before.neighbor !== NO_NEIGHBOR && before.neighbor !== neighbor) {
      replaced.push({ direction: d, neighbor: before.neighbor })
      await prisma.gameLocationLink.deleteMany({
        where: { game, number: before.neighbor, direction: d.opposite, neighbor: number }
      })
    }
    if (neighbor === null) {
      await prisma.gameLocationLink.deleteMany({ where: { game, number, direction: d.key } })
      continue
    }
    await prisma.gameLocationLink.upsert({
      where: { game_number_direction: { game, number, direction: d.key } },
      create: { game, number, direction: d.key, neighbor },
      update: { neighbor }
    })
    if (neighbor === NO_NEIGHBOR) continue
    const back = { game, number: neighbor, direction: d.opposite }
    const existing = await prisma.gameLocationLink.findUnique({ where: { game_number_direction: back } })
    if (!existing) {
      await prisma.gameLocationLink.create({ data: { ...back, neighbor: number } })
    }
  }

  const campaignId = Number(body.campaignId)
  if (Number.isInteger(campaignId)) {
    if (replaced.length) {
      const [origin, replacements] = await Promise.all([
        prisma.boardTile.findUnique({ where: { campaignId_number: { campaignId, number } } }),
        prisma.locationReplacement.findMany({ where: { campaignId } })
      ])
      for (const { direction, neighbor } of replaced) {
        if (!origin) break
        await prisma.boardTile.deleteMany({
          where: {
            campaignId,
            number: resolveLocation(neighbor, replacements),
            x: origin.x + direction.dx,
            y: origin.y + direction.dy,
            revealed: false
          }
        })
      }
    }
    await placeKnownNeighbors(campaignId, game, number)
    broadcast(campaignId, { type: 'links.updated', data: { number } })
  }
  return { success: true }
})
