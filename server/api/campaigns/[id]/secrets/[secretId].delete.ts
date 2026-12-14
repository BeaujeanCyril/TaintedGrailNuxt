import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const secretId = parseInt(getRouterParam(event, 'secretId') || '')
  if (isNaN(campaignId) || isNaN(secretId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }
  const { count } = await prisma.campaignSecret.deleteMany({ where: { id: secretId, campaignId } })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Secret non trouvé' })
  }
  broadcast(campaignId, { type: 'secret.deleted', data: { id: secretId } })
  return { success: true }
})
