import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Fiche complète d'un lieu du jeu : /api/game-locations/101?game=<id du jeu>
export default defineEventHandler(async (event) => {
  const number = parseInt(getRouterParam(event, 'number') || '')
  const { game } = getQuery(event)
  if (isNaN(number)) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  }
  const location = await prisma.gameLocation.findUnique({
    where: { game_number: { game: getGame(typeof game === 'string' ? game : null).id, number } }
  })
  if (!location) {
    throw createError({ statusCode: 404, statusMessage: 'Lieu inconnu du référentiel' })
  }
  return location
})
