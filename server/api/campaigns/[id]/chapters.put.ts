import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, parseChapterSlices, discardedChapters } from '~/utils/games'

// Met à jour la progression d'un chapitre ; le nombre de chapitres et de parts dépend du jeu.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const chapter = Number(body?.chapter)
  const slices = Number(body?.slices)

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }

  const chapters = getGame(campaign.game).chapters
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > chapters.length) {
    throw createError({ statusCode: 400, statusMessage: `Chapitre invalide (1-${chapters.length})` })
  }
  const max = chapters[chapter - 1].parts
  if (!Number.isInteger(slices) || slices < 0 || slices > max) {
    throw createError({ statusCode: 400, statusMessage: `Parts invalides (0-${max})` })
  }

  const label = chapters[chapter - 1].label
  if (slices > 0 && discardedChapters(chapters, campaign).has(label)) {
    throw createError({
      statusCode: 400,
      statusMessage: `Le chapitre ${label} est écarté : une autre branche du chapitre ${label.replace(/[^0-9]+$/, '')} a été engagée`
    })
  }

  const arr = parseChapterSlices(campaign.chapterSlices, chapters)
  arr[chapter - 1] = slices

  const updated = await prisma.campaign.update({
    where: { id: campaignId },
    data: { chapterSlices: arr.join(',') }
  })

  broadcast(campaignId, { type: 'chapter.updated', data: { chapter, slices, chapterSlices: updated.chapterSlices } })
  return updated
})
