import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const saveId = parseInt(getRouterParam(event, 'saveId') || '')
  if (isNaN(campaignId) || isNaN(saveId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })

  // Seulement une sauvegarde de cette campagne
  const { count } = await prisma.save.deleteMany({ where: { id: saveId, campaignId } })
  if (!count) throw createError({ statusCode: 404, statusMessage: 'Sauvegarde non trouvée' })

  broadcast(campaignId, { type: 'save.deleted', data: { id: saveId } })
  return { success: true }
})
