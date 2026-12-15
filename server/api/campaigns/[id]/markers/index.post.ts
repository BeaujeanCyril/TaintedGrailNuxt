import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { loadMenhirCampaign } from '~/server/utils/menhirs'
import { MARKER_KINDS, markerData } from '~/server/utils/markers'

// Pose un précurseur ou un gardien : { kind, name?, locationNumber? }
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const campaign = await loadMenhirCampaign(campaignId)
  const body = await readBody(event)
  if (!MARKER_KINDS.includes(body?.kind)) {
    throw createError({ statusCode: 400, statusMessage: 'Indiquez précurseur ou gardien' })
  }
  if (await prisma.campaignMarker.count({ where: { campaignId } }) >= 20) {
    throw createError({ statusCode: 400, statusMessage: 'Trop de précurseurs et de gardiens sur le plateau' })
  }
  const marker = await prisma.campaignMarker.create({ data: { ...markerData(body, campaign.replacements), kind: body.kind, campaignId } })
  broadcast(campaignId, { type: 'campaign.updated', data: {} })
  return marker
})
