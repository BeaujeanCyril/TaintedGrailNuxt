import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Lieux du jeu, version légère pour les listes : ?game=<id du jeu>
export default defineEventHandler(async (event) => {
  const { game } = getQuery(event)
  const rows = await prisma.gameLocation.findMany({
    where: { game: getGame(typeof game === 'string' ? game : null).id },
    orderBy: { number: 'asc' }
  })
  return rows.map(r => ({
    number: r.number,
    name: r.name,
    image: r.image,
    symbols: r.symbols,
    spot: r.spot,
    isRule: r.isRule,
    apart: r.apart
  }))
})
