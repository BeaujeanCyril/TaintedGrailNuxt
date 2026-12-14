import prisma from '~/server/utils/prisma'
import { requireGame } from '~/server/utils/gameLocations'

// Change les réglages d'un jeu : { game, cardBleed } (null = revenir à la valeur par défaut)
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const game = requireGame(body?.game)
  const cardBleed = body?.cardBleed
  if (cardBleed !== null && (typeof cardBleed !== 'number' || !(cardBleed >= 0 && cardBleed <= 0.1))) {
    throw createError({ statusCode: 400, statusMessage: 'Marge invalide : de 0 à 10 %' })
  }
  return prisma.gameSetting.upsert({ where: { game }, create: { game, cardBleed }, update: { cardBleed } })
})
