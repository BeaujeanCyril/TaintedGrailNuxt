import { broadcast } from '~/server/utils/wsHub'
import { inCampaign, requireAutomation } from '~/server/utils/lock'
import { resolveLocation } from '~/utils/games'
import { GIFT_KEYS, type GiftKey } from '~/utils/rules/group'
import { automationOn } from '~/utils/automation'
import { RESOURCE_CAP } from '~/utils/rules/resources'

// Don entre deux personnages d'un même lieu (livret p. 9 et 11) : { from, to, resource, amount }.
// Seules la Nourriture et la Richesse se donnent ; pas pendant une rencontre (l'appli ne le sait pas : aux joueurs d'y veiller).
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const { from, to, resource, amount } = (await readBody(event)) ?? {}
  if (isNaN(campaignId) || !Number.isInteger(from) || !Number.isInteger(to) || from === to
    || !GIFT_KEYS.includes(resource) || !Number.isInteger(amount) || amount < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Don invalide' })
  }
  const key = resource as GiftKey
  const updated = await inCampaign(campaignId, async (tx) => {
    const campaign = await tx.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { characters: true, replacements: true } })
    requireAutomation(campaign, 'group')
    const giver = campaign.characters.find(c => c.id === from)
    const taker = campaign.characters.find(c => c.id === to)
    if (!giver || !taker) throw createError({ statusCode: 400, statusMessage: "Un personnage n'est pas de cette campagne" })
    const resolve = (n: number | null) => (n === null ? null : resolveLocation(n, campaign.replacements))
    if (resolve(giver.locationNumber) !== resolve(taker.locationNumber)) {
      throw createError({ statusCode: 400, statusMessage: `${giver.characterType} et ${taker.characterType} ne sont pas dans le même lieu` })
    }
    if (giver[key] < amount) throw createError({ statusCode: 400, statusMessage: `${giver.characterType} n'en a que ${giver[key]}` })
    if (automationOn(campaign, 'resourceCap') && taker[key] + amount > RESOURCE_CAP) {
      throw createError({ statusCode: 400, statusMessage: `${taker.characterType} en aurait plus de ${RESOURCE_CAP} : il ne peut en recevoir que ${Math.max(RESOURCE_CAP - taker[key], 0)}` })
    }
    return [
      await tx.character.update({ where: { id: giver.id }, data: { [key]: giver[key] - amount } }),
      await tx.character.update({ where: { id: taker.id }, data: { [key]: taker[key] + amount } })
    ]
  })
  for (const c of updated) broadcast(campaignId, { type: 'character.updated', data: c })
  return { characters: updated }
})
