import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Référentiel des noms du jeu demandé : { "101": "Nom", ... }
// ?kind=location|secret&game=<id du jeu> : la famille de numérotation découle du jeu.
export default defineEventHandler(async (event) => {
  const { kind, game } = getQuery(event)
  if (kind !== 'location' && kind !== 'secret') {
    throw createError({ statusCode: 400, statusMessage: 'kind doit valoir location ou secret' })
  }
  const family = getGame(typeof game === 'string' ? game : null).locationFamily
  const rows = await prisma.reference.findMany({ where: { kind, family } })
  return Object.fromEntries(rows.map(r => [r.number, r.name])) as Record<string, string>
})
