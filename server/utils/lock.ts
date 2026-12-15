import type { Prisma } from '@prisma/client'
import prisma from '~/server/utils/prisma'
import { automationOn, AUTOMATIONS, type AutomationKey, type AutomationState } from '~/utils/automation'

export type Tx = Prisma.TransactionClient

// Tout changement des compteurs d'une campagne passe par ici : la ligne de la campagne est verrouillée le
// temps de lire puis d'écrire, si bien que deux gestes envoyés au même instant (double appui, deux appareils)
// se suivent au lieu de se marcher dessus. Sans cela, deux dons simultanés dupliquaient une ressource.
// Une erreur levée dans `work` annule tout ce qu'il a écrit.
export function inCampaign<T>(campaignId: number, work: (tx: Tx) => Promise<T>): Promise<T> {
  if (!Number.isInteger(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "Campaign" WHERE id = ${campaignId} FOR UPDATE`
    if (!rows.length) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
    return work(tx)
  })
}

// Refuse une route dont le groupe a coupé le levier (les boutons sont déjà masqués : ceci couvre un écran resté ouvert)
export function requireAutomation(campaign: AutomationState, key: AutomationKey) {
  if (!automationOn(campaign, key)) {
    const label = AUTOMATIONS.find(a => a.key === key)?.label ?? key
    throw createError({ statusCode: 400, statusMessage: `« ${label} » est coupé pour cette campagne` })
  }
}
