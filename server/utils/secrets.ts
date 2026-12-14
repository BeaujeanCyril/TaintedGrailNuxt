import prisma from '~/server/utils/prisma'

// Propriétaire d'un secret : null = le groupe, sinon un personnage de la campagne
export async function readSecretOwner(campaignId: number, value: unknown): Promise<number | null> {
  if (value === null || value === undefined || value === '') return null
  const characterId = Number(value)
  const character = Number.isInteger(characterId)
    ? await prisma.character.findFirst({ where: { id: characterId, campaignId } })
    : null
  if (!character) {
    throw createError({ statusCode: 400, statusMessage: 'Personnage inconnu dans cette campagne' })
  }
  return characterId
}
