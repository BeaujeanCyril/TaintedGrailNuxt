import prisma from '~/server/utils/prisma'
import { getGame, resolveLocation } from '~/utils/games'
import { isMenhirActive } from '~/utils/rules/menhirs'
import { lightAround } from '~/server/utils/board'
import { broadcast } from '~/server/utils/wsHub'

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

// Un menhir actif sur le plateau fait apparaître, face visible, les neuf lieux qu'il éclaire
// (jeux qui ont la règle du Wyrd, si la campagne ne l'a pas coupée). Les autres appareils sont prévenus si le plateau a changé.
export async function lightMenhir(campaign: { id: number; game: string; autoWyrd: boolean; replacements?: { fromNumber: number; toNumber: number }[] }, menhir: { intensity: number | null; locationNumber: number | null } | null) {
  if (!menhir || !menhir.locationNumber || !isMenhirActive(menhir.intensity) || !getGame(campaign.game).hasWyrd || !campaign.autoWyrd) return
  // Un lieu remplacé depuis la pose du menhir : c'est son remplaçant qui est sur le plateau
  if (await lightAround(campaign.id, campaign.game, resolveLocation(menhir.locationNumber, campaign.replacements ?? []))) {
    broadcast(campaign.id, { type: 'board.updated', data: {} })
  }
}
