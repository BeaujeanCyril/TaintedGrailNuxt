import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Actions de la journée (livret p. 8-9) : { action: 'explore' | 'pass' | 'unpass' }.
// Explorer coûte 1 énergie. Passer est gratuit et définitif pour la journée ; 'unpass' corrige une erreur.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const { action } = (await readBody(event)) ?? {}
  const character = await prisma.character.findFirst({ where: { id: characterId, campaignId } })
  if (!character) throw createError({ statusCode: 404, statusMessage: 'Personnage non trouvé' })

  let data: { energy?: number; passed?: boolean }
  if (action === 'pass') data = { passed: true }
  else if (action === 'unpass') data = { passed: false }
  else if (action === 'explore') {
    if (character.passed) throw createError({ statusCode: 400, statusMessage: `${character.characterType} a passé : plus d'action avant demain` })
    if (character.energy < 1) throw createError({ statusCode: 400, statusMessage: `${character.characterType} n'a plus d'énergie pour explorer` })
    data = { energy: character.energy - 1 }
  } else throw createError({ statusCode: 400, statusMessage: 'Action inconnue' })

  const updated = await prisma.character.update({ where: { id: characterId }, data })
  broadcast(campaignId, { type: 'character.updated', data: updated })
  return updated
})
