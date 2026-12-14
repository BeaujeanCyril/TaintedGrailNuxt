import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Clés de direction connues d'un jeu : { "101": { "N": 102, "E": 105 }, ... }
export default defineEventHandler(async (event) => {
  const { game } = getQuery(event)
  const rows = await prisma.gameLocationLink.findMany({
    where: { game: getGame(typeof game === 'string' ? game : null).id }
  })
  const links: Record<string, Record<string, number>> = {}
  for (const r of rows) (links[r.number] ??= {})[r.direction] = r.neighbor
  return links
})
