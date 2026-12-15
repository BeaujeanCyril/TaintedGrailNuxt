import { runDusk } from '~/server/utils/day'

// Crépuscule : repos, énergie et rêves de chaque personnage.
// { eaters: [id des personnages qui mangent 1 nourriture], dryRun?: true pour le seul compte rendu }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const eaters = Array.isArray(body?.eaters) ? body.eaters.filter((n: unknown) => Number.isInteger(n)) : []
  return runDusk(campaignId, eaters, body?.dryRun === true)
})
