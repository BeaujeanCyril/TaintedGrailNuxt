import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { validateCharacters } from '~/server/utils/games'
import { getGame, MAX_CHARACTERS } from '~/utils/games'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { characters: true }
  })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  if (campaign.characters.length >= MAX_CHARACTERS) {
    throw createError({
      statusCode: 400,
      statusMessage: `Une campagne ne peut avoir que ${MAX_CHARACTERS} personnages maximum`
    })
  }

  const [data] = validateCharacters(
    getGame(campaign.game),
    [body],
    campaign.characters.map(c => c.characterType)
  )

  const character = await prisma.character.create({
    data: { ...data, campaignId }
  })

  broadcast(campaignId, { type: 'character.created', data: character })
  return character
})
