import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, resolveLocation } from '~/utils/games'

// Lieu du précurseur et du gardien, nom du gardien.
// Corps : { precursorLocation?, guardianLocation?, guardianName? } ; un lieu à null le retire du plateau.
const FIELDS = ['precursorLocation', 'guardianLocation'] as const

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { replacements: true }
  })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  if (!getGame(campaign.game).hasGuardians) {
    throw createError({ statusCode: 400, statusMessage: 'Ce jeu n\'a ni précurseur ni gardien' })
  }

  const data: Partial<Record<typeof FIELDS[number], number | null>> & { guardianName?: string | null } = {}
  if (body && 'guardianName' in body) {
    const name = typeof body.guardianName === 'string' ? body.guardianName.trim() : ''
    data.guardianName = name || null
  }
  for (const field of FIELDS) {
    if (!(field in (body ?? {}))) continue
    const v = body[field]
    if (v === null || v === '') {
      data[field] = null
    } else if (Number.isInteger(v) && v >= 1) {
      // Un lieu retiré mène à son remplaçant, comme pour les personnages
      data[field] = resolveLocation(v, campaign.replacements)
    } else {
      throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
    }
  }

  const updated = await prisma.campaign.update({ where: { id: campaignId }, data })
  broadcast(campaignId, { type: 'campaign.updated', data: updated })
  return updated
})
