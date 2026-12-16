import prisma from '~/server/utils/prisma'
import type { HistoryChange } from '~/utils/history'

// Bornes du chapitre et de la partie en cours, pour que l'historique se cantonne à ce qui se joue maintenant.
// - Chapitre : il commence à la sauvegarde « Fin du chapitre … » la plus récente (créée à la fin du chapitre précédent).
//   Sans elle (premier chapitre, ancienne campagne), pas de borne : tout l'historique est du chapitre.
// - Partie : elle commence à la dernière action qui a placé la campagne dans cette partie (hors annulations et
//   actions annulées) ; sans elle, la partie a commencé avec le chapitre.
// Aucune écriture, aucun changement de schéma.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  if (isNaN(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { currentChapter: true, chapterPart: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })

  const save = await prisma.save.findFirst({
    where: { campaignId, name: { startsWith: 'Fin du chapitre ' } },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true }
  })
  const chapterStart = campaign.currentChapter && save ? save.createdAt.toISOString() : null

  let partStart: string | null = null
  if (campaign.currentChapter && campaign.chapterPart !== null) {
    const rows = await prisma.campaignEvent.findMany({
      where: { campaignId, undoneAt: null, label: { not: 'Annulation' }, ...(save ? { createdAt: { gte: save.createdAt } } : {}) },
      orderBy: { id: 'desc' },
      select: { createdAt: true, changes: true }
    })
    for (const row of rows) {
      const changes = Array.isArray(row.changes) ? (row.changes as unknown as HistoryChange[]) : []
      if (changes.some(c => c.stat === 'chapterPart' && c.chapter === campaign.currentChapter && c.to === campaign.chapterPart)) {
        partStart = row.createdAt.toISOString()
        break
      }
    }
  }
  return { chapter: campaign.currentChapter, part: campaign.chapterPart, chapterStart, partStart: partStart ?? chapterStart }
})
