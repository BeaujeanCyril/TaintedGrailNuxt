import { runDawn } from '~/server/utils/day'

// Aube : menhirs qui s'éteignent, pénalité du Wyrd, cadrans qui baissent.
// { dryRun?: true pour le seul compte rendu }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  return runDawn(campaignId, body?.dryRun === true)
})
