import prisma from '~/server/utils/prisma'
import { DIRECTIONS, effectiveSides, type LinkMap } from '~/utils/directions'
import { findTravelPath } from '~/utils/rules/travelPath'
import { litLocations } from '~/utils/rules/wyrd'
import { getGame, resolveLocation } from '~/utils/games'
import type { MenhirDial } from '~/utils/rules/menhirs'

interface TravelCampaign {
  game: string
  replacements: { fromNumber: number; toNumber: number }[]
  boardTiles: { number: number; x: number; y: number }[]
}
interface PlanCampaign extends TravelCampaign {
  menhirs: { intensity: MenhirDial; locationNumber: number | null }[]
}

async function loadLinks(game: string): Promise<LinkMap> {
  const rows = await prisma.gameLocationLink.findMany({ where: { game } })
  const links: LinkMap = {}
  for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
  return links
}

// Voyage de plus d'un pas : le plus court chemin sur les cartes posées, 1 énergie par pas.
// Le Wyrd s'applique quand le jeu l'a et qu'au moins un menhir est actif (les lieux éclairés ; aucun menhir actif :
// aucune restriction, comme pour l'affichage du plateau).
export async function planTravel(campaign: PlanCampaign, from: number, to: number): Promise<number[]> {
  const links = await loadLinks(campaign.game)
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)
  const lit = getGame(campaign.game).hasWyrd ? litLocations(campaign.boardTiles, campaign.menhirs, resolve) : null
  const result = findTravelPath({ from, to, tiles: campaign.boardTiles, links, replacements: campaign.replacements, lit })
  if (!result.ok) throw createError({ statusCode: 400, statusMessage: result.message })
  return result.path
}

// Livret p. 8 : on voyage vers un lieu voisin (jamais en diagonale) relié par une clé de direction.
// Refuse le voyage avec la raison ; `from` et `to` sont déjà résolus (lieux remplacés).
export async function assertLinked(campaign: TravelCampaign, from: number, to: number) {
  const fromTile = campaign.boardTiles.find(t => t.number === from)
  const toTile = campaign.boardTiles.find(t => t.number === to)
  if (!fromTile || !toTile) throw createError({ statusCode: 400, statusMessage: `Le lieu ${toTile ? from : to} n'est pas sur le plateau` })
  const step = DIRECTIONS.find(d => fromTile.x + d.dx === toTile.x && fromTile.y + d.dy === toTile.y)
  if (!step) throw createError({ statusCode: 400, statusMessage: `Voyage impossible : ${to} n'est pas voisin de ${from} (pas de diagonale)` })
  const rows = await prisma.gameLocationLink.findMany({ where: { game: campaign.game } })
  const links: LinkMap = {}
  for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
  const linked = effectiveSides(from, links, campaign.replacements)[step.key] === to
    || effectiveSides(to, links, campaign.replacements)[step.opposite] === from
  if (!linked) throw createError({ statusCode: 400, statusMessage: `Voyage impossible : aucune clé de direction ne relie ${from} et ${to}` })
}

// Le trajet d'un lieu à l'autre, tel que le voyage le veut : un pas vers un voisin relié, sinon le plus court
// chemin sur les cartes posées (Wyrd compris). Sans route, le refus du voyage d'un pas est celui qu'on renvoie.
export async function routeBetween(campaign: PlanCampaign, from: number, to: number): Promise<number[]> {
  try {
    await assertLinked(campaign, from, to)
    return [from, to]
  } catch (e) {
    try { return await planTravel(campaign, from, to) } catch (planError: any) {
      if (planError?.statusMessage?.includes('Wyrd') || planError?.statusMessage?.includes('au-delà')) throw planError
      throw e
    }
  }
}
