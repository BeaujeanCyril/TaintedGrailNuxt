import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'

// « Noter pour revenir » : ajoute une ligne aux notes du groupe sur un lieu, depuis un choix fermé pour l'instant.
// La note vit dans le champ « Notes sur le lieu » de l'onglet Notes, comme une note saisie à la main. Le lieu est créé
// s'il n'est pas encore noté. Une ligne identique déjà présente n'est pas ajoutée deux fois.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const number = Number(body?.location)
  const line = typeof body?.line === 'string' ? body.line.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 500) : ''
  if (isNaN(campaignId) || !Number.isInteger(number) || number <= 0 || !line) {
    throw createError({ statusCode: 400, statusMessage: 'Lieu et texte de la note requis' })
  }
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, game: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })

  const existing = await prisma.location.findUnique({ where: { campaignId_number: { campaignId, number } } })
  if (existing) {
    const lines = (existing.notes ?? '').split(/\r?\n/).map(l => l.trim())
    if (lines.includes(line)) return { added: false, notes: existing.notes ?? '' }
    const notes = [(existing.notes ?? '').replace(/\s+$/, ''), line].filter(Boolean).join('\n')
    const location = await prisma.location.update({ where: { id: existing.id }, data: { notes }, include: { entries: { orderBy: { number: 'asc' } } } })
    broadcast(campaignId, { type: 'location.updated', data: location })
    return { added: true, notes }
  }
  // Lieu pas encore noté : on le crée avec le nom que le jeu lui donne
  const game = await prisma.gameLocation.findUnique({ where: { game_number: { game: campaign.game, number } }, select: { name: true } })
  const location = await prisma.location.create({
    data: { campaignId, number, name: game?.name || `Lieu ${number}`, notes: line },
    include: { entries: { orderBy: { number: 'asc' } } }
  })
  broadcast(campaignId, { type: 'location.created', data: location })
  return { added: true, notes: line }
})
