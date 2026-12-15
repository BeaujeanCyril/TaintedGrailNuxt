import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { lightMenhir, loadMenhirCampaign, menhirData } from '~/server/utils/menhirs'

// Pose un menhir : { intensity?, locationNumber? }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const campaign = await loadMenhirCampaign(campaignId)
  const data = menhirData(await readBody(event), campaign.replacements)

  const menhir = await prisma.menhir.create({ data: { ...data, campaignId } })
  await lightMenhir(campaign, menhir)
  broadcast(campaignId, { type: 'menhir.updated', data: menhir })
  return menhir
})
