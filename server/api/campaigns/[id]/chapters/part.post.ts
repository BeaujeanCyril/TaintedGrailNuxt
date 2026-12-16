import { broadcast } from '~/server/utils/wsHub'
import { inCampaign } from '~/server/utils/lock'
import { MAX_CHAPTER_PART, getGame, ordinalPart, parseChapterSlices } from '~/utils/games'

// Fin d'une partie de chapitre. Corps : { part: number } — la partie que l'on DÉBUTE, obligatoire, et qui
// n'est pas forcément la suivante.
// - La campagne avait une partie en cours : elle est terminée, une part de plus s'allume sur le suivi des
//   chapitres (chapterSlices compte les parties terminées du chapitre), et la partie choisie devient la partie en cours.
// - La campagne n'en avait pas : on dit seulement où l'on en est, rien ne s'allume.
// Le nombre de parties connu du jeu guide l'écran, mais ne bloque pas ici : si le livre annonce une partie
// que l'appli ne connaît pas, les joueurs doivent pouvoir la noter. L'historique suit les deux changements
// en une seule entrée (server/plugins/history.ts) et sait les annuler.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const part = Number(body?.part)
  if (!Number.isInteger(part) || part < 1 || part > MAX_CHAPTER_PART) {
    throw createError({ statusCode: 400, statusMessage: `Indiquez la partie que vous débutez (1-${MAX_CHAPTER_PART})` })
  }

  const result = await inCampaign(campaignId, async (tx) => {
    const campaign = await tx.campaign.findUnique({ where: { id: campaignId }, select: { game: true, currentChapter: true, chapterPart: true, chapterSlices: true } })
    if (!campaign?.currentChapter) {
      throw createError({ statusCode: 400, statusMessage: 'Aucun chapitre en cours : choisissez d\'abord le chapitre' })
    }
    const ended = campaign.chapterPart
    if (ended === part) {
      throw createError({ statusCode: 400, statusMessage: `La ${ordinalPart(part)} partie est déjà la partie en cours` })
    }
    const data: { chapterPart: number; chapterSlices?: string } = { chapterPart: part }
    if (ended !== null) {
      const chapters = getGame(campaign.game).chapters
      const index = chapters.findIndex(c => c.label === campaign.currentChapter)
      if (index >= 0) {
        const arr = parseChapterSlices(campaign.chapterSlices, chapters)
        arr[index] = Math.min(chapters[index].parts, arr[index] + 1)
        data.chapterSlices = arr.join(',')
      }
    }
    const updated = await tx.campaign.update({ where: { id: campaignId }, data })
    return { updated, ended, chapter: campaign.currentChapter }
  })

  if (event.context.history) {
    event.context.history.label = result.ended !== null
      ? `Chapitre ${result.chapter} : partie ${result.ended} terminée, partie ${part} débutée`
      : `Chapitre ${result.chapter} : partie en cours précisée (${ordinalPart(part)} partie)`
  }
  const { updated } = result
  broadcast(campaignId, { type: 'chapter.updated', data: { currentChapter: updated.currentChapter, chapterPart: updated.chapterPart, chapterSlices: updated.chapterSlices } })
  return { currentChapter: updated.currentChapter, chapterPart: updated.chapterPart, chapterSlices: updated.chapterSlices }
})
