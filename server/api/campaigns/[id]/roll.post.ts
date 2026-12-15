import { randomInt } from 'node:crypto'
import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Lancer montré à toute la table : { kind: 'token' | 'd6' }. Le jeton a une face Graal et une face Crâne.
// Rien n'est enregistré et rien ne change dans la partie : le résultat part seulement sur tous les écrans.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const { kind } = (await readBody(event)) ?? {}
  if (isNaN(campaignId) || !['token', 'd6'].includes(kind)) throw createError({ statusCode: 400, statusMessage: 'Lancer invalide' })
  if (!await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true } })) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  const result = kind === 'token' ? (randomInt(2) === 0 ? 'grail' : 'skull') : randomInt(1, 7)
  // id : pour qu'un écran n'affiche pas deux fois le lancer qu'il vient de demander
  const roll = { id: `${Date.now()}-${randomInt(1_000_000)}`, kind, result }
  broadcast(campaignId, { type: 'roll', data: roll })
  return roll
})
