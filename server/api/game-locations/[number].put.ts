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
  // « Même emplacement que la carte X » : on rejoint le groupe de X, et X y entre s'il était seul
  if (data.spot) {
    if (data.spot === number) data.spot = null
    else {
      const other = await prisma.gameLocation.findUnique({ where: { game_number: { game, number: data.spot } } })
      if (!other) throw createError({ statusCode: 400, statusMessage: `Le lieu ${data.spot} n'existe pas` })
      const mine = await prisma.gameLocation.findUnique({ where: { game_number: { game, number } } })
      const spot = other.spot ?? Math.min(other.number, number)
      if (!other.spot) await prisma.gameLocation.update({ where: { game_number: { game, number: other.number } }, data: { spot, spotEdited: true } })
      // Les cartes qui partageaient déjà l'emplacement de celle-ci suivent
      if (mine?.spot && mine.spot !== spot) await prisma.gameLocation.updateMany({ where: { game, spot: mine.spot }, data: { spot, spotEdited: true } })
      data.spot = spot
    }
  }
  const { count } = await prisma.gameLocation.updateMany({ where: { game, number }, data: { ...data, edited: true } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Lieu inconnu du référentiel' })
  }
  return prisma.gameLocation.findUnique({ where: { game_number: { game, number } } })
})
