import prisma from '~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  const id = parseInt(getRouterParam(event, 'id') || '')

  if (isNaN(id)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'ID invalide'
    })
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: {
      locations: {
        include: {
          entries: {
            orderBy: { number: 'asc' }
          }
        },
        orderBy: { number: 'asc' }
      },
      characters: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: { traitCards: { orderBy: [{ trait: 'asc' }, { number: 'asc' }] } }
      },
      secrets: {
        orderBy: { number: 'asc' }
      },
      replacements: {
        orderBy: { fromNumber: 'asc' }
      },
      menhirs: {
        orderBy: { id: 'asc' }
      },
      markers: { orderBy: { id: 'asc' } },
      boardTiles: true,
      dials: { orderBy: { id: 'asc' } }
    }
  })

  if (!campaign) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Campagne non trouvee'
    })
  }

  return campaign
})
