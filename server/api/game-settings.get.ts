import prisma from '~/server/utils/prisma'
import { getGame } from '~/utils/games'

// Réglages d'un jeu : la valeur de l'administration si elle existe, sinon celle de utils/games.ts
export default defineEventHandler(async (event) => {
  const { game } = getQuery(event)
  const def = getGame(typeof game === 'string' ? game : null)
  const stored = await prisma.gameSetting.findUnique({ where: { game: def.id } })
  const backup = await prisma.gameSetting.findUnique({ where: { game: `${def.id}#measured-backup` }, select: { game: true } })
  return { game: def.id, cardBleed: stored?.cardBleed ?? def.cardBleed, defaultCardBleed: def.cardBleed, overlaps: stored?.overlaps ?? {}, hasMeasuredBackup: !!backup }
})
