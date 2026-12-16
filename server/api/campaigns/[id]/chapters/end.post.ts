import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, parseHistory, parseChapterPlayed, writeChapterPlayed, discardedChapters, pickStats } from '~/utils/games'

// Fin de chapitre : sauvegarde l'état des personnages, range le chapitre en cours dans
// l'historique et passe au chapitre choisi par les joueurs (pas forcément le numéro suivant).
// Corps : { nextChapter: string | null } — null = fin de la campagne.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const nextChapter: string | null = typeof body?.nextChapter === 'string' && body.nextChapter ? body.nextChapter : null

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { characters: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } }
  })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }

  const chapters = getGame(campaign.game).chapters
  const history = parseHistory(campaign.chapterHistory)
  if (campaign.currentChapter && !history.includes(campaign.currentChapter)) {
    history.push(campaign.currentChapter)
  }
  const after = { ...campaign, currentChapter: null, chapterHistory: history.join(',') }

  if (nextChapter !== null) {
    if (!chapters.some(c => c.label === nextChapter)) {
      throw createError({ statusCode: 400, statusMessage: `Chapitre inconnu : ${nextChapter}` })
    }
    if (history.includes(nextChapter)) {
      throw createError({ statusCode: 400, statusMessage: `Le chapitre ${nextChapter} est déjà terminé` })
    }
    if (discardedChapters(chapters, after).has(nextChapter)) {
      throw createError({ statusCode: 400, statusMessage: `Le chapitre ${nextChapter} est écarté : l'autre branche a été jouée` })
    }
  }

  const ended = campaign.currentChapter

  // Une sauvegarde seulement quand un chapitre se termine vraiment
  // (une ancienne campagne sans chapitre en cours ne fait qu'en choisir un)
  const save = ended
    ? await prisma.save.create({
        data: {
          name: `Fin du chapitre ${ended}`,
          chapter: ended,
          campaignId,
          characters: {
            // L'état est lu en base, pas envoyé par la page : c'est ce que tout le monde voit à l'écran
            create: campaign.characters.map(c => ({
              characterType: c.characterType,
              playerName: c.playerName,
              ...pickStats(c as unknown as Record<string, unknown>),
              locationNumber: c.locationNumber
            }))
          }
        },
        include: { characters: true }
      })
    : null

  // La partie que l'on jouait se termine avec son chapitre : sa part s'allume sur le suivi
  let chapterSlices = campaign.chapterSlices
  const endedIndex = chapters.findIndex(c => c.label === ended)
  if (endedIndex >= 0 && campaign.chapterPart !== null) {
    const played = parseChapterPlayed(chapterSlices, chapters)[endedIndex]
    if (!played.includes(campaign.chapterPart)) chapterSlices = writeChapterPlayed(chapterSlices, chapters, endedIndex, [...played, campaign.chapterPart])
  }

  const updated = await prisma.campaign.update({
    where: { id: campaignId },
    // Un chapitre commence par sa 1re partie
    data: { currentChapter: nextChapter, chapterPart: nextChapter ? 1 : null, chapterHistory: history.join(','), chapterSlices }
  })

  if (save) broadcast(campaignId, { type: 'save.created', data: save })
  broadcast(campaignId, { type: 'chapter.updated', data: { currentChapter: nextChapter, chapterPart: updated.chapterPart, chapterHistory: updated.chapterHistory, chapterSlices: updated.chapterSlices } })
  return { campaign: updated, save }
})
