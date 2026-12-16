import { broadcast } from '~/server/utils/wsHub'
import { inCampaign } from '~/server/utils/lock'
import { MAX_CHAPTER_PART } from '~/utils/games'

// Fin d'une partie de chapitre : la campagne passe à la partie choisie par les joueurs, qui n'est pas
// forcément la suivante. Corps : { part: number | null } — null = partie non précisée.
// Le nombre de parties connu du jeu guide l'écran, mais ne bloque pas ici : si le livre annonce une partie
// que l'appli ne connaît pas, les joueurs doivent pouvoir la noter. L'historique suit ce changement
// (server/plugins/history.ts) et sait l'annuler.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const part: number | null = body?.part === null || body?.part === undefined ? null : Number(body.part)
  if (part !== null && (!Number.isInteger(part) || part < 1 || part > MAX_CHAPTER_PART)) {
    throw createError({ statusCode: 400, statusMessage: `Partie invalide (1-${MAX_CHAPTER_PART})` })
  }

  const updated = await inCampaign(campaignId, async (tx) => {
    const campaign = await tx.campaign.findUnique({ where: { id: campaignId }, select: { currentChapter: true } })
    if (!campaign?.currentChapter) {
      throw createError({ statusCode: 400, statusMessage: 'Aucun chapitre en cours : choisissez d\'abord le chapitre' })
    }
    return tx.campaign.update({ where: { id: campaignId }, data: { chapterPart: part } })
  })

  broadcast(campaignId, { type: 'chapter.updated', data: { currentChapter: updated.currentChapter, chapterPart: updated.chapterPart } })
  return { currentChapter: updated.currentChapter, chapterPart: updated.chapterPart }
})
