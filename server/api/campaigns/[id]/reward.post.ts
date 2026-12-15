import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { automationOn } from '~/utils/automation'
import { applyGains, cleanGains, type Gains } from '~/utils/rules/reward'

// Report d'une récompense ou d'une perte : { gains: { idPersonnage: { food: 2, health: -1, … } } }.
// Tout est appliqué d'un bloc, ou rien.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = (await readBody(event)) ?? {}
  if (isNaN(campaignId) || !body.gains || typeof body.gains !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Récompense invalide' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, include: { characters: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  const cap = automationOn(campaign, 'energyCap')
  const updates = []
  for (const [id, raw] of Object.entries(body.gains)) {
    const character = campaign.characters.find(c => c.id === parseInt(id))
    if (!character) throw createError({ statusCode: 400, statusMessage: "Un personnage n'est pas de cette campagne" })
    let gains: Gains
    try { gains = cleanGains(raw) } catch (e: any) { throw createError({ statusCode: 400, statusMessage: e.message }) }
    if (Object.keys(gains).length) updates.push(prisma.character.update({ where: { id: character.id }, data: applyGains(character, gains, character.tracks, cap) }))
  }
  if (!updates.length) throw createError({ statusCode: 400, statusMessage: 'Rien à reporter' })
  const updated = await prisma.$transaction(updates)
  for (const c of updated) broadcast(campaignId, { type: 'character.updated', data: c })
  return { characters: updated }
})
