import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { readSecretOwner } from '~/server/utils/secrets'

// Change le propriétaire d'un secret : { characterId } (null = le groupe)
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const secretId = parseInt(getRouterParam(event, 'secretId') || '')
  const body = await readBody(event)
  if (isNaN(campaignId) || isNaN(secretId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }

  const characterId = await readSecretOwner(campaignId, body?.characterId)
  const { count } = await prisma.campaignSecret.updateMany({ where: { id: secretId, campaignId }, data: { characterId } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Secret non trouvé' })
  }
  broadcast(campaignId, { type: 'secret.updated', data: { id: secretId, characterId } })
  return { success: true }
})
