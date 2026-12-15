import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { pickStats } from '~/utils/games'

// Remet les personnages de la campagne dans l'état d'une de SES sauvegardes, d'un bloc.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const saveId = parseInt(getRouterParam(event, 'saveId') || '')
  if (isNaN(campaignId) || isNaN(saveId)) throw createError({ statusCode: 400, statusMessage: 'ID invalide' })

  const save = await prisma.save.findFirst({ where: { id: saveId, campaignId }, include: { characters: true } })
  if (!save) throw createError({ statusCode: 404, statusMessage: 'Sauvegarde non trouvée' })

  await prisma.$transaction(save.characters.map(savedChar => prisma.character.updateMany({
    where: { campaignId, characterType: savedChar.characterType },
    data: { ...pickStats(savedChar), locationNumber: savedChar.locationNumber }
  })))

  broadcast(campaignId, { type: 'save.restored', data: { saveId, name: save.name } })
  // Les écrans du plateau écoutent ce message-ci
  broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
  return { success: true, restoredFrom: save.name }
})
