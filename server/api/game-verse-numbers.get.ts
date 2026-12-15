import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Numéros des versets d'un lieu (ou du Livre des Secrets), dans l'ordre : ?game=<jeu>&location=<lieu>
// Sert à dire quels numéros existent quand celui qu'on a tapé n'existe pas.
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const location = typeof query.location === 'string' && /^\d+$/.test(query.location) ? parseInt(query.location) : null
  if (location === null) {
    throw createError({ statusCode: 400, statusMessage: 'Indiquez game et location' })
  }
  const game = getGame(typeof query.game === 'string' ? query.game : null).id
  const rows = await prisma.gameVerse.findMany({
    where: { game, locationNumber: location },
    select: { number: true },
    orderBy: { number: 'asc' }
  })
  return rows.map(r => r.number)
})
