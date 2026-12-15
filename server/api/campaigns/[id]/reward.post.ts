import { broadcast } from '~/server/utils/wsHub'
import { inCampaign, requireAutomation } from '~/server/utils/lock'
import { automationOn } from '~/utils/automation'
import { GAIN_KEYS, applyGains, cleanGains, type Gains } from '~/utils/rules/reward'

// Report d'un gain ou d'une perte : { gains: { idPersonnage: { food: 2, health: -1, … } } }.
// Tout est appliqué d'un bloc, ou rien. Seuls les compteurs qui changent sont écrits.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = (await readBody(event)) ?? {}
  if (isNaN(campaignId) || !body.gains || typeof body.gains !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Récompense invalide' })
  }
  const updated = await inCampaign(campaignId, async (tx) => {
    const campaign = await tx.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { characters: true } })
    requireAutomation(campaign, 'reward')
    const cap = automationOn(campaign, 'energyCap')
    const done = []
    for (const [id, raw] of Object.entries(body.gains)) {
      const character = campaign.characters.find(c => c.id === parseInt(id))
      if (!character) throw createError({ statusCode: 400, statusMessage: "Un personnage n'est pas de cette campagne" })
      let gains: Gains
      try { gains = cleanGains(raw) } catch (e: any) { throw createError({ statusCode: 400, statusMessage: e.message }) }
      if (!Object.keys(gains).length) continue
      const after = applyGains(character, gains, character.tracks, cap, automationOn(campaign, 'resourceCap'))
      const data = Object.fromEntries(GAIN_KEYS.filter(k => after[k] !== character[k]).map(k => [k, after[k]]))
      done.push(Object.keys(data).length ? await tx.character.update({ where: { id: character.id }, data }) : character)
    }
    if (!done.length) throw createError({ statusCode: 400, statusMessage: 'Rien à reporter' })
    return done
  })
  for (const c of updated) broadcast(campaignId, { type: 'character.updated', data: c })
  return { characters: updated }
})
