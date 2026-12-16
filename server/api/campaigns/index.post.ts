import prisma from '~/server/utils/prisma'
import { validateCharacters, assertTeamSize } from '~/server/utils/games'
import { getGame, isGameId } from '~/utils/games'

// Crée une campagne avec son jeu et son équipe (2 à 4 personnages) en une fois.
export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (!body?.name?.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Le nom de la campagne est requis' })
  }
  if (!isGameId(body.game)) {
    throw createError({ statusCode: 400, statusMessage: 'Choisissez le jeu de la campagne' })
  }

  const game = getGame(body.game)
  const inputs = Array.isArray(body.characters) ? body.characters : []
  assertTeamSize(inputs.length)
  const characters = validateCharacters(game, inputs)

  return prisma.campaign.create({
    data: {
      name: body.name.trim(),
      game: game.id,
      chapterSlices: game.chapters.map(() => 0).join(','),
      currentChapter: game.chapters[0]?.label ?? null,
      chapterPart: game.chapters.length ? 1 : null,
      characters: { create: characters }
    }
  })
})
