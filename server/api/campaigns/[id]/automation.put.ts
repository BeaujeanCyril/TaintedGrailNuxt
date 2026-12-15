import { inCampaign } from '~/server/utils/lock'
import { broadcast } from '~/server/utils/wsHub'
import { AUTOMATIONS } from '~/utils/automation'

// Automatismes d'une campagne, que le groupe peut couper ou remettre en cours de partie :
// { clé: booléen } avec les clés de utils/automation.ts. Rien d'autre ne change : aucune carte
// n'est retirée, aucun compteur n'est touché.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = (await readBody(event)) ?? {}
  if (isNaN(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  const updated = await inCampaign(campaignId, async (tx) => {
  const campaign = await tx.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { options: true } })

  // Anciens noms des deux premiers réglages, encore acceptés
  const given: Record<string, unknown> = { ...body }
  if ('autoWyrd' in given) given.wyrd = given.autoWyrd
  if ('autoDay' in given) given.day = given.autoDay

  const data: { autoWyrd?: boolean; autoDay?: boolean; options?: Record<string, boolean> } = {}
  const options = { ...((campaign.options as Record<string, boolean> | null) ?? {}) }
  for (const { key } of AUTOMATIONS) {
    if (given[key] === undefined) continue
    if (typeof given[key] !== 'boolean') throw createError({ statusCode: 400, statusMessage: 'Réglage invalide' })
    if (key === 'wyrd') data.autoWyrd = given[key] as boolean
    else if (key === 'day') data.autoDay = given[key] as boolean
    else options[key] = given[key] as boolean
  }
  data.options = options
  return tx.campaign.update({ where: { id: campaignId }, data, select: { id: true, autoWyrd: true, autoDay: true, options: true } })
  })
  broadcast(campaignId, { type: 'campaign.updated', data: updated })
  return updated
})
