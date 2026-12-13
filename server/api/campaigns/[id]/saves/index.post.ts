import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { pickStats } from '~/utils/games'

interface SaveCharacterInput {
  characterType: string
  playerName: string
  locationNumber: number | null
  [stat: string]: unknown
}

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') as string)
  const body = await readBody<{
    name: string
    characters: SaveCharacterInput[]
  }>(event)

  if (!body.name?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Le nom de la sauvegarde est requis'
    })
  }

  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { currentChapter: true } })

  const save = await prisma.save.create({
    data: {
      name: body.name.trim(),
      chapter: campaign?.currentChapter ?? null,
      campaignId,
      characters: {
        create: body.characters.map(char => ({
          characterType: char.characterType,
          playerName: char.playerName,
          ...pickStats(char),
          locationNumber: char.locationNumber
        }))
      }
    },
    include: {
      characters: true
    }
  })

  broadcast(campaignId, { type: 'save.created', data: save })
  return save
})
