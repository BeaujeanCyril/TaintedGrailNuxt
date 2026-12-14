import prisma from '~/server/utils/prisma'
import { requireGame } from '~/server/utils/gameLocations'
import { DIRECTIONS, NO_NEIGHBOR } from '~/utils/directions'

// Déplace une carte sur la carte du jeu (administration) : { game, number, neighbors: { N?: 102, ... } }
// La carte quitte ses anciennes voisines (clés et accroches), puis est reliée à celles de sa
// nouvelle case, dans les deux sens. neighbors vide : la carte est simplement détachée.
// Un côté noté « pas de passage », sur elle ou sur la voisine, reste tel quel : les deux cartes
// sont alors seulement accrochées. Sinon le lien devient une clé de direction.
// reject : [{ number, direction, neighbor }], les voisinages proposés que ce déplacement contredit ;
// ils sont retirés des propositions, sinon la carte serait ramenée à son ancienne place.
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const game = requireGame(body?.game)
  const number = body?.number
  const neighbors = body?.neighbors ?? {}
  if (!Number.isInteger(number) || number < 1 || typeof neighbors !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu ou voisines invalides' })
  }
  const given = DIRECTIONS.filter(d => neighbors[d.key] !== undefined && neighbors[d.key] !== null)
  for (const d of given) {
    const m = neighbors[d.key]
    if (!Number.isInteger(m) || m < 1 || m === number) {
      throw createError({ statusCode: 400, statusMessage: `Voisine invalide (${d.label.toLowerCase()})` })
    }
  }
  if (new Set(given.map(d => neighbors[d.key])).size !== given.length) {
    throw createError({ statusCode: 400, statusMessage: 'Le même lieu ne peut pas être sur deux côtés' })
  }

  await prisma.$transaction(async (tx) => {
    // La carte quitte sa place : ses liens vers des cartes, et ceux des cartes qui la désignent
    await tx.gameLocationLink.deleteMany({ where: { game, number, neighbor: { not: NO_NEIGHBOR } } })
    await tx.gameLocationLink.deleteMany({ where: { game, neighbor: number } })
    await tx.gameLocationAttach.deleteMany({ where: { game, OR: [{ number }, { neighbor: number }] } })
    for (const d of given) {
      const m: number = neighbors[d.key]
      const [mine, theirs] = await Promise.all([
        tx.gameLocationLink.findUnique({ where: { game_number_direction: { game, number, direction: d.key } } }),
        tx.gameLocationLink.findUnique({ where: { game_number_direction: { game, number: m, direction: d.opposite } } })
      ])
      if (mine?.neighbor === NO_NEIGHBOR || theirs?.neighbor === NO_NEIGHBOR) {
        // pas de passage entre elles : accroche seule ; la voisine quitte celle qu'elle avait là
        const old = await tx.gameLocationAttach.findUnique({ where: { game_number_direction: { game, number: m, direction: d.opposite } } })
        if (old) await tx.gameLocationAttach.deleteMany({ where: { game, number: old.neighbor, direction: d.key, neighbor: m } })
        await tx.gameLocationAttach.deleteMany({ where: { game, number: m, direction: d.opposite } })
        await tx.gameLocationAttach.createMany({
          data: [
            { game, number, direction: d.key, neighbor: m },
            { game, number: m, direction: d.opposite, neighbor: number }
          ]
        })
        continue
      }
      // La voisine avait peut-être une autre carte de ce côté : celle-ci perd son lien retour
      const before = await tx.gameLocationLink.findUnique({
        where: { game_number_direction: { game, number: m, direction: d.opposite } }
      })
      if (before && before.neighbor !== NO_NEIGHBOR) {
        await tx.gameLocationLink.deleteMany({ where: { game, number: before.neighbor, direction: d.key, neighbor: m } })
      }
      for (const link of [
        { number, direction: d.key, neighbor: m },
        { number: m, direction: d.opposite, neighbor: number }
      ]) {
        await tx.gameLocationLink.upsert({
          where: { game_number_direction: { game, number: link.number, direction: link.direction } },
          create: { game, ...link },
          update: { neighbor: link.neighbor }
        })
      }
    }
  })
  const reject = Array.isArray(body?.reject) ? body.reject.slice(0, 60) : []
  for (const r of reject) {
    const d = DIRECTIONS.find(x => x.key === r?.direction)
    if (!d || !Number.isInteger(r.number) || !Number.isInteger(r.neighbor)) continue
    for (const [n, direction, out] of [[r.number, d.key, r.neighbor], [r.neighbor, d.opposite, r.number]] as const) {
      const row = await prisma.gameLinkSuggestion.findUnique({ where: { game_number_direction: { game, number: n, direction } } })
      if (!row || !Array.isArray(row.candidates)) continue
      await prisma.gameLinkSuggestion.update({
        where: { game_number_direction: { game, number: n, direction } },
        data: { candidates: (row.candidates as any[]).filter(c => c?.number !== out) }
      })
    }
  }
  return { success: true }
})
