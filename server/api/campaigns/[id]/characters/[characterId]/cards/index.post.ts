import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { TRAITS, type TraitKey } from '~/utils/games'

// Achat d'une carte de caractéristique : { trait, number }.
// Possible dès que le personnage a au moins 2 dans cette caractéristique.
const MIN_TRAIT_FOR_CARD = 2

export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const body = await readBody(event)
  const number = Number(body?.number)
  const trait = TRAITS.find(t => t.key === body?.trait)

  if (isNaN(campaignId) || isNaN(characterId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID invalide' })
  }
  if (!trait) {
    throw createError({ statusCode: 400, statusMessage: 'Caractéristique inconnue' })
  }
  if (!Number.isInteger(number) || number < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de carte invalide' })
  }

  const character = await prisma.character.findFirst({ where: { id: characterId, campaignId } })
  if (!character) {
    throw createError({ statusCode: 404, statusMessage: 'Personnage non trouvé' })
  }
  const level = (character as unknown as Record<TraitKey, number>)[trait.key]
  if (level < MIN_TRAIT_FOR_CARD) {
    throw createError({
      statusCode: 400,
      statusMessage: `${character.characterType} a ${level} en ${trait.label} : il faut au moins ${MIN_TRAIT_FOR_CARD} pour acheter une carte`
    })
  }
  const duplicate = await prisma.traitCard.findUnique({ where: { characterId_number: { characterId, number } } })
  if (duplicate) {
    throw createError({ statusCode: 400, statusMessage: `${character.characterType} a déjà la carte ${number}` })
  }

  const card = await prisma.traitCard.create({ data: { characterId, trait: trait.key, number } })
  broadcast(campaignId, { type: 'card.updated', data: card })
  return card
})
