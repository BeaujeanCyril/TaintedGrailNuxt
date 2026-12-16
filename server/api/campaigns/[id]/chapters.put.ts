import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { MAX_CHAPTER_PART, getGame, parseChapterPlayed, writeChapterPlayed, discardedChapters } from '~/utils/games'

// Correction à la main du suivi d'un chapitre. Corps : { chapter, part, played } — la partie `part` du
// chapitre n° `chapter` (rang dans le jeu, à partir de 1) est marquée jouée ou non jouée.
// Ancienne forme encore acceptée : { chapter, slices } = les parties 1 à `slices` sont jouées.
// La partie en cours de la campagne n'est pas touchée.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const chapter = Number(body?.chapter)
  const legacy = body?.part === undefined
  const slices = Number(body?.slices)
  const part = Number(body?.part)
  const played = body?.played !== false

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
  if (legacy && (!Number.isInteger(slices) || slices < 0 || slices > max)) {
    throw createError({ statusCode: 400, statusMessage: `Parts invalides (0-${max})` })
  }
  // Une partie hors définition peut avoir été jouée (« Autre partie… ») : on l'accepte jusqu'au plafond
  if (!legacy && (!Number.isInteger(part) || part < 1 || part > MAX_CHAPTER_PART)) {
    throw createError({ statusCode: 400, statusMessage: `Partie invalide (1-${MAX_CHAPTER_PART})` })
  }

  const label = chapters[chapter - 1].label
  if ((legacy ? slices > 0 : played) && discardedChapters(chapters, campaign).has(label)) {
    throw createError({
      statusCode: 400,
      statusMessage: `Le chapitre ${label} est écarté : une autre branche du chapitre ${label.replace(/[^0-9]+$/, '')} a été engagée`
    })
  }

  const before = parseChapterPlayed(campaign.chapterSlices, chapters)[chapter - 1]
  const after = legacy
    ? Array.from({ length: slices }, (_, i) => i + 1)
    : played ? [...before, part] : before.filter(n => n !== part)

  const updated = await prisma.campaign.update({
    where: { id: campaignId },
    data: { chapterSlices: writeChapterPlayed(campaign.chapterSlices, chapters, chapter - 1, after) }
  })

  broadcast(campaignId, { type: 'chapter.updated', data: { chapter, chapterSlices: updated.chapterSlices } })
  return updated
})
