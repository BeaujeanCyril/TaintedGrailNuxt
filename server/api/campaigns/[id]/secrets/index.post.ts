import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { readSecretOwner } from '~/server/utils/secrets'

// Ajoute un secret : { number, characterId? } ; sans personnage, il appartient au groupe
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const number = Number(body?.number)

  if (isNaN(campaignId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  }
  if (!Number.isInteger(number) || number < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de secret invalide' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }
  const characterId = await readSecretOwner(campaignId, body?.characterId)

  const existing = await prisma.campaignSecret.findUnique({
    where: { campaignId_number: { campaignId, number } },
    include: { character: true }
  })
  if (existing) {
    throw createError({
      statusCode: 400,
      statusMessage: `Le secret ${number} est déjà détenu par ${existing.character?.characterType ?? 'le groupe'}`
    })
  }

  const secret = await prisma.campaignSecret.create({ data: { campaignId, number, characterId } })
  broadcast(campaignId, { type: 'secret.updated', data: secret })
  return secret
})
