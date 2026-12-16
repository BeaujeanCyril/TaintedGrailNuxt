import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { diffSnapshots, historyLabel, holdingsLabel, snapshotCampaign, type Snapshot } from '~/server/utils/history'

// Après une action réussie sur une campagne : si des compteurs de personnages ont changé, on l'écrit
// dans l'historique (voir server/middleware/history.ts). Une panne ici ne doit jamais gêner la partie.
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('afterResponse', async (event) => {
    const h = event.context.history as { campaignId: number; rest: string; before: Snapshot; label?: string } | undefined
    if (!h || getResponseStatus(event) >= 400) return
    try {
      // Restaurer une sauvegarde remplace tous les statuts et secrets d'un coup : on ne les détaille pas
      const restore = /^saves\/\d+\/restore\/?(\?|$)/.test(h.rest)
      const changes = diffSnapshots(h.before, await snapshotCampaign(h.campaignId), !restore)
      if (!changes.length) return
      const undo = /^history\/\d+\/undo\/?(\?|$)/.test(h.rest)
      const label = h.label ?? (undo ? null : holdingsLabel(changes)) ?? historyLabel(h.rest)
      await prisma.campaignEvent.create({ data: { campaignId: h.campaignId, label, changes: changes as any } })
      broadcast(h.campaignId, { type: 'history.updated', data: {} })
    } catch (e) {
      console.error('Historique : écriture impossible', e)
    }
  })
})
