import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// Ce que le lecteur est en train de lire : { location, verse } (null pour effacer).
// L'écran du groupe s'en sert pour afficher l'illustration, jamais le texte.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }
  const read = (v: unknown) => {
    if (v === null || v === undefined) return null
    if (Number.isInteger(v) && (v as number) >= 0) return v as number
    throw createError({ statusCode: 400, statusMessage: 'Lieu ou verset invalide' })
  }
  const data = { readingLocation: read(body?.location), readingVerse: read(body?.verse) }

  const { count } = await prisma.campaign.updateMany({ where: { id: campaignId }, data })
  if (!count) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  broadcast(campaignId, { type: 'reading.updated', data })
  return data
})
