import prisma from '~/server/utils/prisma'
import { gameLocationData, requireGame } from '~/server/utils/gameLocations'

// Ajoute au référentiel une carte Lieu absente du contenu importé : { game, number, name, symbols? }
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const game = requireGame(body?.game)
  const number = body?.number
  if (!Number.isInteger(number) || number < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  }
  const data = gameLocationData({ ...body, name: body?.name ?? '' })
  const existing = await prisma.gameLocation.findUnique({ where: { game_number: { game, number } } })
  if (existing) {
    throw createError({ statusCode: 400, statusMessage: `Le lieu ${number} existe déjà : ${existing.name}` })
  }
  return prisma.gameLocation.create({ data: { game, number, name: data.name!, ...data, edited: true } })
})
