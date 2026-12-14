import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Cartes accrochées d'un jeu (voisines par le dessin, sans clé de direction) : { "251": { "S": 252 }, ... }
export default defineEventHandler(async (event) => {
  const { game } = getQuery(event)
  const rows = await prisma.gameLocationAttach.findMany({
    where: { game: getGame(typeof game === 'string' ? game : null).id }
  })
  const out: Record<string, Record<string, number>> = {}
  for (const r of rows) (out[r.number] ??= {})[r.direction] = r.neighbor
  return out
})
