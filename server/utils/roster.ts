import prisma from '~/server/utils/prisma'
import { applyRoster, type Roster } from '~/utils/roster'
import { characterSupport, getGame } from '~/utils/games'
import { readTracks, tracksOf } from '~/utils/rules/day'

const KEY = 'roster'

// Ce que l'administration a saisi (vide si rien)
export async function readRoster(): Promise<Roster> {
  const doc = await prisma.referenceDoc.findUnique({ where: { key: KEY } })
  const data = (doc?.data ?? {}) as Partial<Roster>
  return { supports: data.supports ?? {}, characters: data.characters ?? {} }
}

// Relit la base et met à jour les fiches en mémoire du serveur
export async function loadRoster() {
  const roster = await readRoster()
  applyRoster(roster)
  return roster
}

export async function saveRoster(roster: Roster) {
  await prisma.referenceDoc.upsert({ where: { key: KEY }, create: { key: KEY, data: roster as any }, update: { data: roster as any } })
  applyRoster(roster)
  return roster
}

// Personnages créés avant que le plateau et les pistes ne soient figés à la création : on leur
// donne une fois pour toutes les valeurs en vigueur. Ceux qui en ont déjà ne sont jamais retouchés.
export async function freezeCharacters() {
  const all = await prisma.character.findMany({
    select: { id: true, characterType: true, support: true, tracks: true, campaign: { select: { game: true } } }
  })
  let done = 0
  for (const c of all) {
    if (readTracks(c.tracks)) continue
    const support = characterSupport(getGame(c.campaign.game), c)
    if (!support) continue
    // Des pistes figées avant l'ajout d'une valeur gardent ce qu'elles ont : on ne complète que le manque
    const kept = (c.tracks && typeof c.tracks === 'object' ? c.tracks : {}) as Record<string, number>
    await prisma.character.update({ where: { id: c.id }, data: { support: support.id, tracks: { ...tracksOf(support), ...kept } } })
    done++
  }
  return done
}
