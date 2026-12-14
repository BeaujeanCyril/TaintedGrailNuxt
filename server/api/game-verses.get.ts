import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Un verset du journal d'exploration.
//   ?id=<identifiant>                          le verset visé par un choix
//   ?game=<jeu>&location=<lieu>                l'entrée du lieu (son premier verset)
//   ?game=<jeu>&location=<lieu>&number=<n>     un verset par son numéro affiché
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const int = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v) ? parseInt(v) : null)

  let verse
  const id = int(query.id)
  if (id !== null) {
    verse = await prisma.gameVerse.findUnique({ where: { id } })
  } else {
    const locationNumber = int(query.location)
    if (locationNumber === null) {
      throw createError({ statusCode: 400, statusMessage: 'Indiquez id, ou game et location' })
    }
    const game = getGame(typeof query.game === 'string' ? query.game : null).id
    const number = int(query.number)
    verse = await prisma.gameVerse.findFirst({
      where: { game, locationNumber, ...(number === null ? {} : { number }) },
      orderBy: { number: 'asc' }
    })
  }
  if (!verse) {
    throw createError({ statusCode: 404, statusMessage: 'Verset introuvable' })
  }

  const [location, numbers] = await Promise.all([
    prisma.gameLocation.findUnique({ where: { game_number: { game: verse.game, number: verse.locationNumber } } }),
    prisma.gameVerse.findMany({
      where: { game: verse.game, locationNumber: verse.locationNumber },
      select: { number: true },
      orderBy: { number: 'asc' }
    })
  ])
  return { ...verse, locationName: location?.name ?? null, entryNumber: numbers[0]?.number ?? verse.number }
})
