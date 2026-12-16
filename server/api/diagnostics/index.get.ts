import prisma from '~/server/utils/prisma'

// Dernières mesures d'écran enregistrées depuis /diagnostic (20 au plus, la plus récente d'abord)
export default defineEventHandler(async () => {
  return prisma.deviceDiagnostic.findMany({ orderBy: { createdAt: 'desc' }, take: 20 })
})
