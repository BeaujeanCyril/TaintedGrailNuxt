import prisma from '~/server/utils/prisma'

// Supprime une mesure d'écran enregistrée
export default defineEventHandler(async (event) => {
  const id = parseInt(getRouterParam(event, 'id') || '')
  if (isNaN(id)) throw createError({ statusCode: 400, statusMessage: 'Identifiant invalide' })
  await prisma.deviceDiagnostic.deleteMany({ where: { id } })
  return { deleted: true }
})
