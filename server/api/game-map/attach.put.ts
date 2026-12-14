import prisma from '~/server/utils/prisma'
import { requireGame } from '~/server/utils/gameLocations'
import { DIRECTIONS } from '~/utils/directions'

// Accroche deux cartes par le dessin, sans clé de direction : { game, number, direction, neighbor }
// neighbor null : retire l'accroche de ce côté. L'accroche vaut dans les deux sens.
// Les clés de direction ne sont pas touchées : « pas de passage » reste « pas de passage ».
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const game = requireGame(body?.game)
  const number = body?.number
  const neighbor = body?.neighbor
  const d = DIRECTIONS.find(x => x.key === body?.direction)
  if (!Number.isInteger(number) || number < 1 || !d) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu ou côté invalide' })
  }
  if (neighbor !== null && (!Number.isInteger(neighbor) || neighbor < 1 || neighbor === number)) {
    throw createError({ statusCode: 400, statusMessage: 'Voisine invalide' })
  }

  await prisma.$transaction(async (tx) => {
    // Ce côté change de voisine : l'ancienne perd son accroche retour, la nouvelle quitte la sienne
    const mine = await tx.gameLocationAttach.findUnique({ where: { game_number_direction: { game, number, direction: d.key } } })
    if (mine) await tx.gameLocationAttach.deleteMany({ where: { game, number: mine.neighbor, direction: d.opposite, neighbor: number } })
    await tx.gameLocationAttach.deleteMany({ where: { game, number, direction: d.key } })
    if (neighbor === null) return
    const theirs = await tx.gameLocationAttach.findUnique({ where: { game_number_direction: { game, number: neighbor, direction: d.opposite } } })
    if (theirs) await tx.gameLocationAttach.deleteMany({ where: { game, number: theirs.neighbor, direction: d.key, neighbor } })
    await tx.gameLocationAttach.deleteMany({ where: { game, number: neighbor, direction: d.opposite } })
    await tx.gameLocationAttach.createMany({
      data: [
        { game, number, direction: d.key, neighbor },
        { game, number: neighbor, direction: d.opposite, neighbor: number }
      ]
    })
  })
  return { success: true }
})
