import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { inCampaign } from '~/server/utils/lock'
import type { HistoryChange } from '~/utils/history'
import { getGame, parseChapterPlayed, writeChapterPlayed } from '~/utils/games'
import { parseBoxes } from '~/server/utils/history'

// Annule une action de l'historique : chaque compteur reprend l'écart inverse (5 → 4 rend +1), sans
// toucher à ce qui a changé depuis ; un lieu n'est rétabli que si le personnage n'a pas bougé depuis.
// L'annulation entre elle-même dans l'historique.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const eventId = parseInt(getRouterParam(event, 'eventId') || '')
  if (isNaN(campaignId) || isNaN(eventId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })

  const skipped = await inCampaign(campaignId, async (tx) => {
    const row = await tx.campaignEvent.findFirst({ where: { id: eventId, campaignId } })
    if (!row) throw createError({ statusCode: 404, statusMessage: 'Action introuvable' })
    if (row.undoneAt) throw createError({ statusCode: 400, statusMessage: 'Cette action est déjà annulée' })
    const changes = row.changes as unknown as HistoryChange[]
    const characters = await tx.character.findMany({ where: { campaignId } })
    const skipped: string[] = []
    for (const c of characters) {
      const data: Record<string, number | null> = {}
      for (const ch of changes.filter(x => x.id === c.id)) {
        const now = (c as unknown as Record<string, number | null>)[ch.stat]
        if (ch.stat === 'locationNumber') {
          if (now === ch.to) data.locationNumber = ch.from
          else skipped.push(`${c.characterType} a changé de lieu depuis`)
        } else if (ch.from !== null && ch.to !== null && now !== null) {
          data[ch.stat] = Math.max(0, now - (ch.to - ch.from))
        }
      }
      if (Object.keys(data).length) await tx.character.update({ where: { id: c.id }, data })
    }
    // Partie de chapitre : rétablie seulement si la campagne en est toujours là où cette action l'a laissée
    for (const ch of changes.filter(x => x.stat === 'chapterPart')) {
      const campaign = await tx.campaign.findUnique({ where: { id: campaignId }, select: { currentChapter: true, chapterPart: true } })
      if (campaign && campaign.currentChapter === ch.chapter && campaign.chapterPart === ch.to) {
        await tx.campaign.update({ where: { id: campaignId }, data: { chapterPart: ch.from } })
      } else {
        skipped.push('la partie de chapitre a changé depuis')
      }
    }
    // Parts du suivi : la partie précise reprend son état d'avant, sauf si elle a été corrigée depuis
    for (const ch of changes.filter(x => x.stat === 'chapterSlices')) {
      const campaign = await tx.campaign.findUnique({ where: { id: campaignId }, select: { game: true, chapterSlices: true } })
      const chapters = campaign ? getGame(campaign.game).chapters : []
      const index = chapters.findIndex(c => c.label === ch.chapter)
      if (!campaign || index < 0 || ch.from === null || ch.to === null) continue
      const played = parseChapterPlayed(campaign.chapterSlices, chapters)[index]
      let next: number[]
      if (ch.part) {
        const has = played.includes(ch.part)
        if ((ch.to === 1) !== has) { skipped.push(`${ch.name} : la partie ${ch.part} a été corrigée depuis`); continue }
        next = has ? played.filter(n => n !== ch.part) : [...played, ch.part]
      } else {
        // Entrée d'avant le suivi par partie (« parties terminées 1 → 2 ») : on retire ou on rend l'écart,
        // en partant des parties les plus hautes
        const delta = ch.to - ch.from
        next = delta > 0
          ? played.slice(0, Math.max(0, played.length - delta))
          : [...played, ...Array.from({ length: chapters[index].parts }, (_, i) => i + 1).filter(n => !played.includes(n)).slice(0, -delta)]
      }
      await tx.campaign.update({ where: { id: campaignId }, data: { chapterSlices: writeChapterPlayed(campaign.chapterSlices, chapters, index, next) } })
    }
    // Statuts : la case reprend son état d'avant, sauf si elle a déjà été changée depuis
    for (const ch of changes.filter(x => x.stat === 'status' && x.statusId && x.box)) {
      const row = await tx.campaignStatus.findUnique({ where: { campaignId_statusId: { campaignId, statusId: ch.statusId! } } })
      const boxes = parseBoxes(row?.checkedBoxes)
      const has = boxes.includes(ch.box!)
      if ((ch.to === 1) !== has) { skipped.push(`${ch.name} : la case ${ch.box} a changé depuis`); continue }
      const next = (has ? boxes.filter(n => n !== ch.box) : [...boxes, ch.box!]).sort((a, b) => a - b).join(',')
      await tx.campaignStatus.upsert({
        where: { campaignId_statusId: { campaignId, statusId: ch.statusId! } },
        update: { checkedBoxes: next },
        create: { campaignId, statusId: ch.statusId!, checkedBoxes: next }
      })
    }
    // Cartes Secret : rendue, reprise ou repassée à son détenteur d'avant, si rien n'a bougé depuis
    const owner = (id: number | null | undefined) => (id != null && characters.some(c => c.id === id) ? id : null)
    for (const ch of changes.filter(x => x.stat === 'secret' && x.secret)) {
      const row = await tx.campaignSecret.findUnique({ where: { campaignId_number: { campaignId, number: ch.secret! } } })
      if (ch.from === 0) {
        if (!row) { skipped.push(`${ch.name} n'est déjà plus détenue`); continue }
        await tx.campaignSecret.delete({ where: { id: row.id } })
      } else if (ch.to === 0) {
        if (row) { skipped.push(`${ch.name} est de nouveau détenue`); continue }
        const at = ch.at ? new Date(ch.at) : null
        await tx.campaignSecret.create({ data: { campaignId, number: ch.secret!, characterId: owner(ch.fromOwnerId), ...(at && !isNaN(at.getTime()) ? { createdAt: at } : {}) } })
      } else {
        if (!row || row.characterId !== (ch.toOwnerId ?? null)) { skipped.push(`${ch.name} a changé de main depuis`); continue }
        await tx.campaignSecret.update({ where: { id: row.id }, data: { characterId: owner(ch.fromOwnerId) } })
      }
    }
    await tx.campaignEvent.update({ where: { id: eventId }, data: { undoneAt: new Date() } })
    return skipped
  })
  broadcast(campaignId, { type: 'character.updated', data: {} })
  broadcast(campaignId, { type: 'chapter.updated', data: {} })
  broadcast(campaignId, { type: 'status.updated', data: {} })
  broadcast(campaignId, { type: 'secret.updated', data: {} })
  return { success: true, skipped }
})
