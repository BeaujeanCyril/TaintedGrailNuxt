import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, resolveLocation } from '~/utils/games'

// Retire le lieu fromNumber : désormais on prend toNumber à sa place.
// Reposter le même fromNumber change son remplaçant.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const fromNumber = Number(body?.fromNumber)
  const toNumber = Number(body?.toNumber)

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }
  if (!Number.isInteger(fromNumber) || fromNumber < 1 || !Number.isInteger(toNumber) || toNumber < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Numéros de lieu invalides' })
  }
  if (fromNumber === toNumber) {
    throw createError({ statusCode: 400, statusMessage: 'Un lieu ne peut pas se remplacer lui-même' })
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { replacements: true }
  })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  if (!getGame(campaign.game).hasReplacements) {
    throw createError({ statusCode: 400, statusMessage: 'Ce jeu ne retire pas de lieux' })
  }

  // Refuse une boucle : si le remplaçant mène déjà au lieu retiré
  const others = campaign.replacements.filter(r => r.fromNumber !== fromNumber)
  if (resolveLocation(toNumber, others) === fromNumber) {
    throw createError({
      statusCode: 400,
      statusMessage: `Le lieu ${toNumber} mène déjà au lieu ${fromNumber} : ce serait une boucle`
    })
  }

  const replacement = await prisma.locationReplacement.upsert({
    where: { campaignId_fromNumber: { campaignId, fromNumber } },
    update: { toNumber },
    create: { campaignId, fromNumber, toNumber }
  })

  // Sur le plateau, la carte retirée laisse sa place à celle qui la remplace
  const successor = resolveLocation(toNumber, [...others, replacement])
  const [oldTile, newTile] = await Promise.all([
    prisma.boardTile.findUnique({ where: { campaignId_number: { campaignId, number: fromNumber } } }),
    prisma.boardTile.findUnique({ where: { campaignId_number: { campaignId, number: successor } } })
  ])
  if (oldTile) {
    if (newTile) await prisma.boardTile.delete({ where: { id: oldTile.id } })
    else await prisma.boardTile.update({ where: { id: oldTile.id }, data: { number: successor } })
    broadcast(campaignId, { type: 'board.updated', data: { number: successor } })
  }

  broadcast(campaignId, { type: 'replacement.updated', data: replacement })
  return replacement
})
