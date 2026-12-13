import prisma from '~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')

  if (isNaN(campaignId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID campagne invalide'
    })
  }

  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  }

  // Les statuts du jeu de la campagne
  const allStatuses = await prisma.status.findMany({
    where: { game: campaign.game },
    orderBy: { name: 'asc' }
  })

  // Recuperer les statuts de la campagne
  const campaignStatuses = await prisma.campaignStatus.findMany({
    where: { campaignId }
  })

  // Combiner les donnees
  const result = allStatuses.map(status => {
    const campaignStatus = campaignStatuses.find(cs => cs.statusId === status.id)
    return {
      id: status.id,
      name: status.name,
      checkboxCount: status.checkboxCount,
      note: status.note,
      noteAt: status.noteAt,
      noteBoxes: status.noteBoxes,
      checkedBoxes: campaignStatus?.checkedBoxes || '',
      campaignStatusId: campaignStatus?.id || null
    }
  })

  return result
})
