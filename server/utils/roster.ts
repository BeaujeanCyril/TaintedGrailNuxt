import prisma from '~/server/utils/prisma'
import { applyRoster, type Roster } from '~/utils/roster'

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
