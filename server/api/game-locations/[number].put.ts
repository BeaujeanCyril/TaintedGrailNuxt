import prisma from '~/server/utils/prisma'
import { gameLocationData, requireGame } from '~/server/utils/gameLocations'

// Corrige une carte Lieu du référentiel : { game, name?, symbols?, dream?, nightmare?, menhirCost? }
// La carte est marquée « modifiée à la main » : un nouvel import du contenu ne l'écrase plus.
export default defineEventHandler(async (event) => {
  const number = parseInt(getRouterParam(event, 'number') || '')
  const body = await readBody(event)
  const game = requireGame(body?.game)
  if (isNaN(number)) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  }
  const data = gameLocationData(body)
  const { count } = await prisma.gameLocation.updateMany({ where: { game, number }, data: { ...data, edited: true } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Lieu inconnu du référentiel' })
  }
  return prisma.gameLocation.findUnique({ where: { game_number: { game, number } } })
})
