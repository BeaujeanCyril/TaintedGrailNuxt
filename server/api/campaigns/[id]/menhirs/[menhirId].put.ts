import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { lightMenhir, loadMenhirCampaign, menhirData } from '~/server/utils/menhirs'

// Change l'intensité ou le lieu d'un menhir
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const menhirId = parseInt(getRouterParam(event, 'menhirId') || '')
  const campaign = await loadMenhirCampaign(campaignId)
  const data = menhirData(await readBody(event), campaign.replacements)

  const { count } = await prisma.menhir.updateMany({ where: { id: menhirId, campaignId }, data })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Menhir non trouvé' })
  }
  const menhir = await prisma.menhir.findUnique({ where: { id: menhirId } })
  await lightMenhir(campaign, menhir)
  broadcast(campaignId, { type: 'menhir.updated', data: menhir })
  return menhir
})
