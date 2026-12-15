import { inCampaign } from '~/server/utils/lock'
import { broadcast } from '~/server/utils/wsHub'
import { resolveLocation } from '~/utils/games'
import { assertLinked } from '~/server/utils/travel'
import { automationOn } from '~/utils/automation'

// Voyage d'un personnage vers un lieu du plateau : { to }. Livret p. 8 : 1 énergie, vers un lieu
// relié par une clé de direction, jamais en diagonale. Poser un personnage qui n'est pas encore sur
// le plateau est gratuit. { free: true } : déplacement spécial, sans coût ni contrôle (effet de jeu).
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const body = await readBody(event)
  if (isNaN(campaignId) || isNaN(characterId) || !Number.isInteger(body?.to)) {
    throw createError({ statusCode: 400, statusMessage: 'Voyage invalide' })
  }
  if (!Number.isInteger(body.to) || body.to < 1) throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  const result = await inCampaign(campaignId, async (tx) => {
  const character = await tx.character.findFirst({
    where: { id: characterId, campaignId },
    include: { campaign: { include: { replacements: true, boardTiles: true } } }
  })
  if (!character) throw createError({ statusCode: 404, statusMessage: 'Personnage non trouvé' })
  const { campaign } = character
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)
  const to = resolve(body.to)
  const from = character.locationNumber ? resolve(character.locationNumber) : null
  const fromTile = from === null ? null : campaign.boardTiles.find(t => t.number === from) ?? null

  let cost = 0
  if (automationOn(campaign, 'travel') && body.free !== true && fromTile && from !== to) {
    await assertLinked(campaign, from!, to)
    if (automationOn(campaign, 'actions') && character.passed) {
      throw createError({ statusCode: 400, statusMessage: `${character.characterType} a passé : plus d'action avant demain` })
    }
    if (character.energy < 1) throw createError({ statusCode: 400, statusMessage: `${character.characterType} n'a plus d'énergie pour voyager` })
    cost = 1
  }
  const updated = await tx.character.update({ where: { id: characterId }, data: { locationNumber: to, ...(cost ? { energy: character.energy - cost } : {}) } })
  return { ...updated, cost }
  })
  broadcast(campaignId, { type: 'character.updated', data: result })
  return result
})
