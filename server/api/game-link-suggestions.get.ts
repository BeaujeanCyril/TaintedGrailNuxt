import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Voisines proposées par l'analyse des illustrations :
//   { "101": { "E": [{ number: 104, score: 9 }, ...], ... }, ... }
export default defineEventHandler(async (event) => {
  const { game } = getQuery(event)
  const rows = await prisma.gameLinkSuggestion.findMany({
    where: { game: getGame(typeof game === 'string' ? game : null).id }
  })
  const out: Record<string, Record<string, unknown>> = {}
  for (const r of rows) (out[r.number] ??= {})[r.direction] = r.candidates
  return out
})
