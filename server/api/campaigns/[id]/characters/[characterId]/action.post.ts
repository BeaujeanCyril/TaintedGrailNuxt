import { broadcast } from '~/server/utils/wsHub'
import { inCampaign } from '~/server/utils/lock'
import { automationOn } from '~/utils/automation'

// Actions de la journée (livret p. 8-9) : { action: 'explore' | 'pass' | 'unpass' }.
// Explorer coûte 1 énergie. Passer est gratuit et définitif pour la journée ; 'unpass' corrige une erreur.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const { action } = (await readBody(event)) ?? {}
  if (isNaN(characterId) || !['explore', 'pass', 'unpass'].includes(action)) {
    throw createError({ statusCode: 400, statusMessage: 'Action inconnue' })
  }
  const updated = await inCampaign(campaignId, async (tx) => {
    const character = await tx.character.findFirst({ where: { id: characterId, campaignId }, include: { campaign: true } })
    if (!character) throw createError({ statusCode: 404, statusMessage: 'Personnage non trouvé' })
    let data: { energy?: number; passed?: boolean }
    if (action === 'pass') data = { passed: true }
    else if (action === 'unpass') data = { passed: false }
    else {
      if (automationOn(character.campaign, 'actions') && character.passed) {
        throw createError({ statusCode: 400, statusMessage: `${character.characterType} a passé : plus d'action avant demain` })
      }
      if (character.energy < 1) throw createError({ statusCode: 400, statusMessage: `${character.characterType} n'a plus d'énergie pour explorer` })
      data = { energy: character.energy - 1 }
    }
    return tx.character.update({ where: { id: characterId }, data })
  })
  broadcast(campaignId, { type: 'character.updated', data: updated })
  return updated
})
