import prisma from '~/server/utils/prisma'
import { requireGame } from '~/server/utils/gameLocations'
import type { Overlaps } from '~/utils/cardCrop'

// Change les réglages d'un jeu :
//  - { game, cardBleed } : la marge des illustrations (null = revenir à la valeur par défaut) ;
//  - { game, overlapPatches: [{ number, side, neighbor, value }] } : règle la bande commune entre une carte et sa voisine
//    (value = part de l'image, de 0 à 0,2 ; null = oublier ce réglage). Les deux peuvent venir ensemble.
type Side = 'N' | 'E' | 'S' | 'W'
interface Patch { number: number; side: Side; neighbor: number; value: number | null }
const SIDES = ['N', 'E', 'S', 'W']

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const game = requireGame(body?.game)
  const cardBleed = body?.cardBleed
  const patches = body?.overlapPatches as Patch[] | undefined
  const hasBleed = cardBleed !== undefined
  if (!hasBleed && patches === undefined) throw createError({ statusCode: 400, statusMessage: 'Rien à enregistrer' })
  if (hasBleed && cardBleed !== null && (typeof cardBleed !== 'number' || !(cardBleed >= 0 && cardBleed <= 0.1))) {
    throw createError({ statusCode: 400, statusMessage: 'Marge invalide : de 0 à 10 %' })
  }
  if (patches !== undefined) {
    if (!Array.isArray(patches) || patches.length > 400) throw createError({ statusCode: 400, statusMessage: 'Réglages de cartes invalides' })
    for (const p of patches) {
      const ok = Number.isInteger(p?.number) && p.number >= 1 && Number.isInteger(p?.neighbor) && p.neighbor >= 1 && SIDES.includes(p?.side)
        && (p.value === null || (typeof p.value === 'number' && p.value >= 0 && p.value <= 0.2))
      if (!ok) throw createError({ statusCode: 400, statusMessage: 'Réglage de carte invalide' })
    }
  }
  const stored = await prisma.gameSetting.findUnique({ where: { game } })
  let overlaps = (stored?.overlaps ?? {}) as Overlaps
  if (patches !== undefined) {
    overlaps = JSON.parse(JSON.stringify(overlaps)) as Overlaps
    for (const p of patches) {
      const sides = (overlaps[p.number] ??= {})
      const neighbors = (sides[p.side] ??= {})
      if (p.value === null) delete neighbors[p.neighbor]
      else neighbors[p.neighbor] = p.value
      if (!Object.keys(neighbors).length) delete sides[p.side]
      if (!Object.keys(sides).length) delete overlaps[p.number]
    }
  }
  return prisma.gameSetting.upsert({
    where: { game },
    create: { game, cardBleed: hasBleed ? cardBleed : null, overlaps: overlaps as object },
    update: { ...(hasBleed ? { cardBleed } : {}), ...(patches !== undefined ? { overlaps: overlaps as object } : {}) }
  })
})
