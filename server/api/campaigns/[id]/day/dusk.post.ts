import { runDusk } from '~/server/utils/day'

// Crépuscule : repos, énergie et rêves de chaque personnage.
// { eaters: [id des personnages qui mangent 1 nourriture], payers?: { <mangeur>: <payeur> } (absent : il paie lui-même),
//   dryRun?: true pour le seul compte rendu }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const eaters = Array.isArray(body?.eaters) ? body.eaters.filter((n: unknown) => Number.isInteger(n)) : []
  // payers : { "mangeur": payeur } ; seuls les couples d'entiers sont gardés, le serveur vérifie le reste
  const payers: Record<number, number> = {}
  if (body?.payers && typeof body.payers === 'object') {
    for (const [k, v] of Object.entries(body.payers)) {
      if (Number.isInteger(Number(k)) && Number.isInteger(v)) payers[Number(k)] = v as number
    }
  }
  return runDusk(campaignId, eaters, body?.dryRun === true, payers)
})
