import { snapshotCampaign } from '~/server/utils/history'

// Avant toute action sur une campagne, on photographie les compteurs des personnages. Après la réponse
// (server/plugins/history.ts), on compare : ce qui a changé entre dans l'historique. Aucune route n'a
// donc à s'en occuper, et une nouvelle route est suivie d'office.
// Ce fichier passe après access.ts (ordre alphabétique) : une requête sans accès n'arrive pas ici.
export default defineEventHandler(async (event) => {
  if (event.method === 'GET' || event.method === 'HEAD' || event.method === 'OPTIONS') return
  const m = /^\/api\/campaigns\/(\d+)\/(.+)$/.exec(event.path || '')
  if (!m) return
  try {
    event.context.history = { campaignId: parseInt(m[1]), rest: m[2], before: await snapshotCampaign(parseInt(m[1])) }
  } catch (e) {
    console.error('Historique : photo impossible', e)
  }
})
