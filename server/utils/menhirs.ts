import prisma from '~/server/utils/prisma'
import { getGame, resolveLocation } from '~/utils/games'

// Charge la campagne d'un menhir et vérifie que le jeu en a
export async function loadMenhirCampaign(campaignId: number) {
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
    throw createError({ statusCode: 400, statusMessage: "Ce jeu n'a pas de menhirs sur le plateau" })
  }
  return campaign
}

// Lit intensité et lieu d'un corps de requête ; un lieu retiré mène à son remplaçant
export function menhirData(body: any, replacements: { fromNumber: number; toNumber: number }[]) {
  const data: { intensity?: number | null; locationNumber?: number | null } = {}
  if (body && 'intensity' in body) {
    // null : menhir inactif ; de 0 à x : actif (voir utils/rules/menhirs.ts)
    if (body.intensity !== null && (!Number.isInteger(body.intensity) || body.intensity < 0)) {
      throw createError({ statusCode: 400, statusMessage: 'Cadran de menhir invalide' })
    }
    data.intensity = body.intensity
  }
  if (body && 'locationNumber' in body) {
    const v = body.locationNumber
    if (v === null || v === '') {
      data.locationNumber = null
    } else if (Number.isInteger(v) && v >= 1) {
      data.locationNumber = resolveLocation(v, replacements)
    } else {
      throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
    }
  }
  return data
}
