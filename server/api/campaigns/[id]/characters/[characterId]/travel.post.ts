import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { resolveLocation } from '~/utils/games'
import { DIRECTIONS, effectiveSides, type LinkMap } from '~/utils/directions'
import { automationOn } from '~/utils/automation'

// Voyage d'un personnage vers un lieu du plateau : { to }. Livret p. 8 : 1 énergie, vers un lieu
// relié par une clé de direction, jamais en diagonale. Poser un personnage qui n'est pas encore sur
// le plateau est gratuit. { free: true } : déplacement spécial, sans coût ni contrôle (effet de jeu).
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const characterId = parseInt(getRouterParam(event, 'characterId') || '')
  const body = await readBody(event)
  if (isNaN(campaignId) || isNaN(characterId) || !Number.isInteger(body?.to)) {
    throw createError({ statusCode: 400, statusMessage: 'Voyage invalide' })
  }
  const character = await prisma.character.findFirst({
    where: { id: characterId, campaignId },
    include: { campaign: { include: { replacements: true, boardTiles: true } } }
  })
  if (!character) throw createError({ statusCode: 404, statusMessage: 'Personnage non trouvé' })
  const { campaign } = character
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)
  const to = resolve(body.to)
  const from = character.locationNumber ? resolve(character.locationNumber) : null
  const fromTile = from === null ? null : campaign.boardTiles.find(t => t.number === from) ?? null
  const toTile = campaign.boardTiles.find(t => t.number === to) ?? null

  let cost = 0
  if (automationOn(campaign, 'travel') && body.free !== true && fromTile && from !== to) {
    if (!toTile) throw createError({ statusCode: 400, statusMessage: `Le lieu ${to} n'est pas sur le plateau` })
    const step = DIRECTIONS.find(d => fromTile.x + d.dx === toTile.x && fromTile.y + d.dy === toTile.y)
    if (!step) throw createError({ statusCode: 400, statusMessage: `Voyage impossible : ${to} n'est pas voisin de ${from} (pas de diagonale)` })
    const rows = await prisma.gameLocationLink.findMany({ where: { game: campaign.game } })
    const links: LinkMap = {}
    for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
    const linked = effectiveSides(from!, links, campaign.replacements)[step.key] === to
      || effectiveSides(to, links, campaign.replacements)[step.opposite] === from
    if (!linked) throw createError({ statusCode: 400, statusMessage: `Voyage impossible : aucune clé de direction ne relie ${from} et ${to}` })
    if (automationOn(campaign, 'actions') && character.passed) {
      throw createError({ statusCode: 400, statusMessage: `${character.characterType} a passé : plus d'action avant demain` })
    }
    if (character.energy < 1) throw createError({ statusCode: 400, statusMessage: `${character.characterType} n'a plus d'énergie pour voyager` })
    cost = 1
  }
  const updated = await prisma.character.update({ where: { id: characterId }, data: { locationNumber: to, energy: character.energy - cost } })
  broadcast(campaignId, { type: 'character.updated', data: updated })
  return { ...updated, cost }
})
